/* CallIt! · « Analyse poussée » (bêta) : les photos en plus de « Scanner une carte » (scanner-carte.js), prises de tout près (un coin,
   un bord, un défaut) ou sous une lampe posée à côté de la carte, la tête presque au ras de la table : les plis, les bosses et les
   rayures ressortent. Sur l'appareil : la carte est retrouvée et remise droite (redresse.js), dans le bon sens (comparée à la photo à
   plat), puis posée exactement à la place de la carte de la photo à plat. L'analyse des faces qui ont des photos en plus est refaite
   avec elles (CallItIA.bords, options lum et gros, live.js). En touchant un défaut : la zone « À plat » et « Lampe sur le côté » côte à
   côte. Bêta : on demande l'avis de ceux qui l'utilisent (table « retours », page « #/lumiere avis »).
   L'image partagée et la page du lien court ne changent pas (présentation v25 verrouillée).
   Il ajoute une ligne sous le bloc Analyse complète et montre un défaut sous la lampe (zoom, appelé par app/analyse.js). #/lumiere, son écran jusqu'au
   28/11/2026, renvoie à « Scanner une carte ». */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof CTR === 'undefined') return;
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[+i]));
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const FACES = ['recto', 'verso'];
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const LOf = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L;
  const okL = L => Array.isArray(L) && L.length === 8 && L.every(v => isFinite(v)) && L[3] - L[0] > 20 && L[7] - L[4] > 20;
  const iaOf = img => img && ((CTR.iaAll || {})[img] || (CTR.ia && CTR.ia.img === img ? CTR.ia : null));
  // Une face se vérifie sous la lumière quand son analyse est là (et ses contours, pour poser la carte au bon endroit)
  const lue = f => { const r = iaOf(imgOf(f)); return !!(r && r.j && r.j.visible !== false && okL(LOf(f))); };
  /* Par face : { img, p: { 1: photo, 2: photo }, g: [gros plans], fait }. Une photo : { id, al (photo alignée, même taille que la photo à
     plat), axe et force (d'où vient la lumière), corr (ressemblance avec la photo à plat), msg (conseil) }.
     Les photos d'une face sont oubliées si sa photo à plat change. */
  const LUM = { face: 'recto', d: {}, run: '', retour: null, depuis: false };
  let NUM = 0;
  const etat = f => { const img = imgOf(f); let d = LUM.d[f]; if (!d || d.img !== img) d = LUM.d[f] = { img, p: {}, g: [], fait: null }; return d; };
  const nb = f => { const d = etat(f); return (d.p[1] ? 1 : 0) + (d.p[2] ? 1 : 0) + d.g.length; };
  const idsOf = f => { const d = etat(f); return [d.p[1], d.p[2], ...d.g].filter(Boolean).map(x => x.id).join('-'); };
  const fait = f => { const d = etat(f), i = idsOf(f); return !!(d.fait && i && d.fait.ids === i); };
  const aFaire = () => FACES.filter(k => lue(k) && nb(k) && !fait(k));
  /* Une photo sous la lampe, donnée par « Scanner une carte » : carte retrouvée, remise droite, dans le bon sens et posée à la
     place de la carte de la photo à plat de la face f (comme une photo prise ici). null si on ne trouve pas la carte. */
  async function lampe(src, f) {
    const img = imgOf(f), L = LOf(f); if (!img || !okL(L)) return null;
    const im = await reduire(await charger(src)), pl = await plat(img);
    const c = await carteDroite(im, Math.round((L[3] - L[0]) / 100 * pl.naturalWidth)); if (!c) return null;
    const a = aligner(c.carte, pl, L), R = window.CallItRedresse; a.id = ++NUM;
    if (R.noteFin) R.noteFin(a.al, { src, q: a.envers ? [2, 3, 0, 1].map(i => c.q[i]) : c.q, r: [L[0], L[4], L[3], L[7]].map(v => v / 100) }); a.msg = a.corr < SEUIL_FACE ? 'face' : a.force < SEUIL_LUM ? 'cote' : '';
    return a;
  }
  window.CallItLumiere = { etat, analyser: () => analyser(), lampe, zoom };

  const LAMPE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h8"/><path d="M8 21l2.6-7.2 4.4-3.3"/><path d="M13.2 6.4l3.6-2.9 3.9 4.9-3.6 2.9z"/><path d="M19.6 12.6l1.1 1.5M17.4 13.9l.5 1.8M21.7 10.4l1.7.5"/></svg>';
  const CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const beta = () => `<span class="lum-beta">${T('Bêta')}</span>`;

  /* ---------- Ligne sous le bloc Analyse complète (écran du résultat) ---------- */
  // « Conseillé » : un pli est soupçonné, ou la carte peut viser une belle note (un pli caché la ferait tomber à 4)
  function conseil() {
    try {
      const N = ctrNote(), js = ctrIaFaces().map(x => x.j);
      return js.some(j => { const p = String(j.plis || '').trim(); return !!p && p !== 'aucun'; }) || N.hi >= 8;
    } catch (e) { return false; }
  }
  function ligne() {
    const fs = FACES.filter(lue); if (!fs.length) return '';
    // Analyse en cours (écran d'attente refermé) : on le dit, le résultat se met à jour tout seul
    if (LUM.run) return `<div class="lum-bloc"><a class="lum-row" href="#/scanner"><span class="lum-ic">${LAMPE}</span><b>${T('Analyse poussée en cours…')}</b>${beta()}<span class="lum-end"><span class="lum-spin" aria-hidden="true"></span></span></a></div>`;
    const ok = fs.filter(fait);
    if (!ok.length) return `<div class="lum-bloc"><a class="lum-row" href="#/scanner"><span class="lum-ic">${LAMPE}</span><b>${T('Analyse poussée')}</b>${beta()}${conseil() ? `<span class="lum-tag">${T('Conseillé')}</span>` : ''}<span class="lum-end">${CHEV}</span></a></div>`;
    const np = ok.reduce((a, k) => a + nb(k), 0), quoi = np > 1 ? T('{0} photos', np) : T('1 photo');
    return `<div class="lum-bloc"><a class="lum-row fait" href="#/scanner"><span class="lum-ic">${LAMPE}</span><b>${T('Analyse poussée faite')}</b>${beta()}<span class="lum-end">${quoi ? `<span>${esc(quoi)}</span>` : ''}${CHEV}</span></a>
      <button type="button" class="linkbtn lum-avis" data-lum="avis">${T('Donner mon avis sur cette bêta')}</button></div>`;
  }

  /* ---------- Une photo sous la lampe : carte retrouvée, remise droite, dans le bon sens, à la place de la carte à plat ---------- */
  const charger = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
  // Très grande photo (24 ou 48 Mpx) : 12 Mpx au plus, comme redresse.js (l'iPhone refuse les très grands canvas)
  async function reduire(im) {
    const W = im.naturalWidth, H = im.naturalHeight, MAX = 12e6; if (W * H <= MAX) return im;
    const k = Math.sqrt(MAX / (W * H)), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return charger(c.toDataURL('image/jpeg', 0.92));
  }
  // { carte, q } : la carte seule, debout (à l'endroit ou à l'envers : aligner() choisit), largeur au plus celle de la carte à plat, et son contour
  async function carteDroite(im, larg) {
    const R = window.CallItRedresse; if (!R) return null;
    // Outil commun (redresse.js). Sous la lampe le dessin n'est pas toujours reconnu : un contour couché est gardé (R.reperer), aligner() dira le sens
    const plate = async q => ({ q, carte: await charger(R.warp(im, q, 0, larg)) }), c = await R.carteDe(im), z = c.ok ? c : R.reperer(im); if (z.ok) return plate(z.q);
    // Dernier recours : la lecture des coins de l'Analyse complète (une lecture de plus)
    if (window.CallItIA && CallItIA.ready()) { const c = await CallItIA.coins(im.src).catch(() => null); if (c && c.q) return plate(c.q); }
    return null;
  }
  /* Empreinte du dessin de la carte (36 × 50) : log de la luminosité moins sa moyenne locale. L'éclairage (dégradé de la
     lampe) disparaît, le dessin reste : on compare la photo sous la lampe à la photo à plat, à l'endroit et à l'envers. */
  function empreinte(src, x, y, w, h) {
    const W = 36, H = 50, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x, y, w, h, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, v = new Float32Array(W * H), o = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) v[i] = Math.log(1 + 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      let s = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = xx + dx, Y = yy + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) { s += v[Y * W + X]; n++; } }
      o[yy * W + xx] = v[yy * W + xx] - s / n;
    }
    let m = 0; o.forEach(a => { m += a; }); m /= o.length;
    let q = 0; for (let i = 0; i < o.length; i++) { o[i] -= m; q += o[i] * o[i]; } q = Math.sqrt(q / o.length) || 1;
    for (let i = 0; i < o.length; i++) o[i] /= q;
    return o;
  }
  const corr = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / a.length; };
  // D'où vient la lumière : luminosité des tiers gauche/droit et haut/bas, comparée à celle de la photo à plat (le dessin s'annule)
  function tiers(src, x, y, w, h) {
    const W = 30, H = 42, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x, y, w, h, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data; let l = 0, r = 0, t = 0, b = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4, v = 4 + 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      if (i < W / 3) l += v; else if (i >= W * 2 / 3) r += v;
      if (j < H / 3) t += v; else if (j >= H * 2 / 3) b += v;
    }
    return { lr: Math.log(l / r), tb: Math.log(t / b) };
  }
  const SEUIL_LUM = Math.log(1.15), SEUIL_FACE = 0.12;
  function aligner(carte, plat, L) {
    const W = plat.naturalWidth, H = plat.naturalHeight;
    const x = L[0] / 100 * W, y = L[4] / 100 * H, w = (L[3] - L[0]) / 100 * W, h = (L[7] - L[4]) / 100 * H;
    const ref = empreinte(plat, x, y, w, h), e = empreinte(carte, 0, 0, carte.naturalWidth, carte.naturalHeight);
    const c0 = corr(ref, e), c180 = corr(ref, e.slice().reverse()), envers = c180 > c0;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#141416'; g.fillRect(0, 0, W, H);
    if (envers) { g.save(); g.translate(x + w, y + h); g.rotate(Math.PI); g.drawImage(carte, 0, 0, w, h); g.restore(); } else g.drawImage(carte, x, y, w, h);
    const A = tiers(cv, x, y, w, h), B = tiers(plat, x, y, w, h), glr = A.lr - B.lr, gtb = A.tb - B.tb;
    return { envers, al: cv.toDataURL('image/jpeg', 0.9), corr: Math.max(c0, c180), axe: Math.abs(glr) >= Math.abs(gtb) ? 'lr' : 'tb', force: Math.max(Math.abs(glr), Math.abs(gtb)) };
  }
  const PLAT = { src: '', im: null };
  async function plat(src) { if (PLAT.src !== src) { PLAT.im = await charger(src); PLAT.src = src; } return PLAT.im; }

  /* ---------- Analyse de la face avec les deux photos ---------- */
  const resume = () => { try { const N = ctrNote(); return { lo: N.lo, hi: N.hi, cond: N.cond || '', rows: N.rows.map(r => `${r[1]} ${r[2] == null ? '-' : r[2]}`).join(', ') }; } catch (e) { return null; } };
  const put = (img, v) => { if (CTR.img === img) CTR.ia = v; else FACES.forEach(k => { if (CTR.faces[k] && CTR.faces[k].img === img) CTR.faces[k].ia = v; }); };
  // Retour au résultat : par l'historique si on vient de lui, en gardant le parcours « Analyser la carte »
  function retour() {
    LUM.retour = LUM.retour || 'analyser';
    if (LUM.depuis && typeof navDepth !== 'undefined' && navDepth > 0) { LUM.depuis = false; goingBack = true; history.back(); }
    else { LUM.depuis = false; location.hash = '#/centrage'; }
  }
  async function analyser() {
    const fs = aFaire(); if (!fs.length || LUM.run) return;
    if (!window.CallItIA || !CallItIA.ready()) {
      const compte = () => toast(T('L’analyse complète (coins, bords, surface) est réservée aux comptes. Le compte est gratuit.'));
      if (membre() && window.CallItCredits) CallItCredits.debloque(analyser).then(ok => { if (!ok) compte(); }); else compte();
      return;
    }
    const avant = resume();
    const jobs = fs.map(f => { const d = etat(f); return { f, d, img: d.img, L: LOf(f), ids: idsOf(f), prec: (iaOf(d.img) || {}).j || null, lum: [d.p[1], d.p[2]].filter(Boolean).map(p => p.al), gros: d.g.map(x => x.q !== undefined || x.lieu || x.pose ? { url: x.url, q: x.q, ou: x.lieu, pose: x.pose } : x.url) }; });
    LUM.run = jobs.map(j => j.f).join(' '); retour();
    if (window.CallItAttente) {
      CallItAttente.ouvrir({ devant: jobs[0].f, faces: Object.fromEntries(FACES.filter(lue).map(k => [k, { img: imgOf(k), L: LOf(k) }])) });
      FACES.filter(k => lue(k) && !fs.includes(k)).forEach(k => CallItAttente.fin(imgOf(k), iaOf(imgOf(k)))); // face sans photo en plus : déjà lue
    }
    let rates = 0;
    await Promise.all(jobs.map(async J => {
      const r = await CallItIA.bords(J.img, J.f, J.L, { lum: J.lum.length ? J.lum : null, gros: J.gros.length ? J.gros : null, avant: J.prec, carte: typeof finitionIA === 'function' ? finitionIA(CTR.key && BYKEY.get(CTR.key), J.f) : '' }); // avant : la lecture d'avant, vérifiée point par point
      if (r && r.j && !r.err && r.j.visible !== false && imgOf(J.f) === J.img) {
        (CTR.iaAll = CTR.iaAll || {})[J.img] = { img: J.img, ...r }; put(J.img, { img: J.img, ...r });
        const gp = Array.isArray(r.j.gros_plans) ? r.j.gros_plans.filter(g => g && typeof g === 'object') : [];
        J.d.g.forEach((x, i) => { const g = gp.find(z => +z.n === i + 1); x.ou = g && g.ou ? String(g.ou).slice(0, 60) : ''; x.box = g && isFinite(g.x) && isFinite(g.y) && isFinite(g.l) ? { x: +g.x, y: +g.y, l: +g.l, h: isFinite(g.h) ? +g.h : +g.l * 88 / 63 } : null; });
        J.d.fait = { ids: J.ids, avant, apres: null, lum: r.lum || 0, gros: r.gros || 0, at: Date.now() };
        if (window.CallItAttente) CallItAttente.fin(J.img, r);
      } else rates++;
    }));
    LUM.run = '';
    const apres = resume(); jobs.forEach(J => { if (J.d.fait && J.d.fait.ids === J.ids) J.d.fait.apres = apres; });
    if (rates) { if (window.CallItAttente) CallItAttente.fermer(); toast(T('L’analyse poussée n’a pas marché. Ton résultat d’avant est gardé.')); }
    render();
  }

  /* ---------- Gros plan touché : « À plat » et « Lampe sur le côté » côte à côte ---------- */
  // Des deux photos sous la lampe, celle où la zone a le plus de relief (contours les plus marqués)
  function relief(src, sx, sy, sw, sh) {
    const n = 64, c = document.createElement('canvas'); c.width = n; c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, sx, sy, sw, sh, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, v = i => 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    let s = 0; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; s += Math.abs(4 * v(i) - v(i - 1) - v(i + 1) - v(i - n) - v(i + n)); }
    return s;
  }
  function zoom(i) { // rend faux si ce défaut n'a été vu ni sous la lampe ni en gros plan : app/analyse.js montre alors la photo à plat
    let N, z, f, d;
    try { N = ctrNote(); z = N.zooms[i]; f = z && FACES.find(k => imgOf(k) === z.img); d = f && LUM.d[f]; } catch (e) { z = null; }
    const vu = !!(d && z && d.img === z.img && d.fait);
    // Un gros plan qui couvre la zone touchée (situé par l'analyse) passe avant les photos sous la lampe
    const gz = vu ? d.g.filter(x => x.box && Math.abs(z.x - x.box.x) <= x.box.l / 2 + 1 && Math.abs(z.y - x.box.y) <= x.box.h / 2 + 1).sort((a, b) => a.box.l * a.box.h - b.box.l * b.box.h)[0] : null;
    const ps = vu ? [d.p[1], d.p[2]].filter(Boolean) : [];
    if (!gz && !ps.length) return false;
    cote(i, z, gz, ps, N); return true;
  }
  async function cote(i, z, gz, ps, N) {
    try {
      const [im, ...lums] = await Promise.all([charger(z.img), ...(gz ? [charger(gz.url)] : ps.map(p => charger(p.al)))]);
      const W = im.naturalWidth, H = im.naturalHeight, { hw, hh, cx, cy } = ctrZoomBox(z);
      const sx = (cx - hw) * W, sy = (cy - hh) * H, sw = 2 * hw * W, sh = 2 * hh * H;
      const k = Math.min(4, 1000 / Math.max(sw, sh)), cnv = src => { const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height); return cv; };
      // Le gros plan entier, à la taille de la zone à plat (rempli, centré)
      const couvre = src => { const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        const w = src.naturalWidth, h = src.naturalHeight, q = Math.max(cv.width / w, cv.height / h); g.drawImage(src, (cv.width - w * q) / 2, (cv.height - h * q) / 2, w * q, h * q); return cv; };
      const lum = gz ? null : lums.map(l => [l, relief(l, sx, sy, sw, sh)]).sort((a, b) => b[1] - a[1])[0][0];
      const row = N.rows.find(r => r[0] === z.k), dlg = document.createElement('dialog'); dlg.className = 'ph-view ctr-zv';
      dlg.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${T('Fermer')}"><span class="lum-pair"><figure data-k="plat"><figcaption>${T('À plat')}</figcaption></figure><figure data-k="lampe"><figcaption>${gz ? T('Gros plan') : T('Lampe sur le côté')}</figcaption></figure></span></button>${row ? `<div class="ctr-zv-cap"><b>${T(row[1])} · ${T(row[3])}</b>${row[4] ? `<span>${esc(row[4])}</span>` : ''}</div>` : ''}</form>`;
      dlg.querySelector('[data-k="plat"]').prepend(cnv(im)); dlg.querySelector('[data-k="lampe"]').prepend(gz ? couvre(lums[0]) : cnv(lum));
      document.body.appendChild(dlg); dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', () => dlg.close()); dlg.showModal();
    } catch (e) { ctrZoomPlat(i); }
  }

  /* ---------- Avis sur la bêta ---------- */
  function avis() {
    const dlg = document.createElement('dialog'); dlg.className = 'sheet';
    // La photo 1 sous la lampe de la face affichée : pour voir comment les gens s'y prennent
    const lp = etat(LUM.face).p[1] || etat(FACES.find(k => etat(k).p[1]) || 'recto').p[1], img = lp ? lp.al : '';
    let juge = '';
    dlg.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${T('Ton avis sur l’analyse poussée')} ${beta()}</b>
      <div class="row lum-juge" role="group">${[['utile', 'Ça m’a aidé'], ['pareil', 'Pas de différence'], ['dur', 'Trop compliqué']].map(([k, l]) => `<button type="button" class="btn small" data-lv="${k}" aria-pressed="false">${T(l)}</button>`).join('')}</div>
      <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${T('Un mot de plus ?')}</b><textarea name="t" class="fld" rows="4" maxlength="2000" placeholder="${esc(T('Ce que les photos en plus ont montré, ce qui était difficile…'))}"></textarea></label>
      ${img ? joindreH(img, 'Joindre cette photo de la carte', true) : ''}
      <div class="btns"><button class="btn" value="cancel" formnovalidate>${T('Annuler')}</button><button class="btn primary" value="ok">${T('Envoyer')}</button></div></form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector('form');
    dlg.addEventListener('click', e => { const b = e.target.closest('button[data-lv]'); if (!b) return; juge = juge === b.dataset.lv ? '' : b.dataset.lv; f.querySelectorAll('button[data-lv]').forEach(x => { const ici = x.dataset.lv === juge; x.classList.toggle('primary', ici); x.setAttribute('aria-pressed', String(ici)); }); });
    dlg.addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'ok' && !f.t.value.trim() && !juge) { e.preventDefault(); f.t.focus(); } }); // rien d'écrit ni de choisi : on reste sur la feuille
    dlg.addEventListener('close', async () => {
      const t = f.t.value.trim(), joint = f.photo && f.photo.checked; dlg.remove();
      if (dlg.returnValue !== 'ok' || (!t && !juge)) return;
      const c0 = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
      const faces = FACES.filter(k => fait(k)).map(k => { const x = etat(k).fait; return `${k} : avant PSA ${x.avant ? x.avant.lo + '-' + x.avant.hi + ' ' + x.avant.cond : '?'}, après PSA ${x.apres ? x.apres.lo + '-' + x.apres.hi + ' ' + x.apres.cond : '?'} (${x.lum} photo(s) sous la lampe, ${x.gros || 0} gros plan(s) lus)${x.apres ? ' · ' + x.apres.rows : ''}`; });
      const conseils = FACES.flatMap(k => [1, 2].map(n => { const p = etat(k).p[n]; return p ? `${k} photo ${n} : lumière ${p.axe} ${Math.exp(p.force).toFixed(2)}, ressemblance ${p.corr.toFixed(2)}${p.msg ? ', conseil ' + p.msg : ''}` : ''; })).filter(Boolean);
      const res = [`Avis bêta analyse poussée : ${{ utile: 'ça m’a aidé', pareil: 'pas de différence', dur: 'trop compliqué' }[juge] || '-'}`, t,
        `Carte : ${c0 ? `${cardName(c0, 'fr')} (${CTR.key})` : CTR.key || '?'}`, ...faces, ...conseils].filter(Boolean).join('\n');
      let shot = '';
      try { if (joint) shot = await shrinkShot(img); } catch (er) { shot = ''; }
      try {
        const c = await supa(); if (!c) throw new Error('hors ligne');
        const { error } = await c.from('retours').insert({ kind: 'bug', texte: res.slice(0, 3000), capture: shot || null, page: '#/lumiere avis poussée', langue: UI, appareil: navigator.userAgent.slice(0, 300) });
        if (error) throw error;
        toast(T('Merci, c’est bien reçu !'));
      } catch (er) { toast(T('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
    });
    dlg.showModal();
  }

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-lum="avis"], a.lum-row'); if (!t) return;
    if (t.dataset.lum) { avis(); return; }
    // La ligne ouvre « Scanner une carte » : on retient la face affichée et d'où l'on vient
    const fs = FACES.filter(lue); LUM.face = fs.includes(CTR.side) ? CTR.side : fs[0] || 'recto'; LUM.retour = CTR.mode || 'analyser'; LUM.depuis = true;
  });

  /* ---------- Branchement dans l'appli ---------- */
  ecran(function () {
    const r = route(), res = r === 'centrage' || r === 'analyse' || r === 'analysis';
    if (r !== 'lumiere' && r !== 'scanner' && !res) LUM.retour = null;
    // Retour sur le résultat : on reste dans « Analyser la carte » (app/centrage.js repasse en « Mesurer » en revenant sur #/centrage), sauf si la
    // photo a changé entre-temps : plus rien de lu à montrer
    if (r === 'centrage' && LUM.retour) { const m = LUM.retour; LUM.retour = null; if (m !== CTR.mode && FACES.some(ctrLue)) { CTR.mode = m; render(); return true; } }
    if (r === 'lumiere') { location.replace('#/scanner'); return true; } // l'ancien écran : une adresse gardée ou un vieux lien
    return () => { // une fois l'écran dessiné
      if (!res) return;
      const full = app.querySelector('.ctr-full');
      if (full && !app.querySelector('.lum-bloc')) full.insertAdjacentHTML('afterend', ligne());
    };
  });
  if (route() === 'lumiere') render();
})();
