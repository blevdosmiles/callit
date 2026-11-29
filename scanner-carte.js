/* CallIt! · « Scanner une carte » (#/scanner), demandé par Jérémie le 28/11/2026 (maquette apercus/scanner-une-carte) :
   un seul écran avec le RECTO (photo ou fichier), le VERSO (facultatif, pareil), puis jusqu'à 6 photos de détails (gros plans,
   photos sous une lampe). Il remplace l'Analyse poussée (#/lumiere renvoie ici) et les étapes Recto puis Verso de « Analyser la
   carte » (#/analyse sans photo renvoie ici). Le résultat de l'analyse reste l'écran d'avant (présentation v25 verrouillée).
   - Chaque photo de face est calée toute seule (CallItRedresse.chargerAuto, redresse.js). Coins pas trouvés, ou « Recaler » :
     l'écran du calage de #/analyse s'ouvre, puis on revient ici.
   - Sans compte : « Scanner la carte » = la reconnaissance gratuite d'avant (runScan, app.js).
   - Avec un compte (recto seul aussi, depuis le 29/11/2026) : « Scanner et analyser » = l'Analyse complète (ctrIaRun), les détails partant avec leur
     face comme gros plans (CallItIA.bords, option gros). Une carte déjà analysée : l'Analyse poussée (CallItLumiere.analyser). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof CTR === 'undefined') return;
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[+i]));
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const param = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k) || '';
  const FACES = ['recto', 'verso'], MAXD = 6;
  // files : la photo d'origine de chaque face (la reconnaissance la lit telle quelle) ; det : les détails { id, url, th, face }
  const SC = { busy: '', files: {}, det: [], recal: '', depart: null };
  // Après le scan (demandé par Jérémie le 29/11/2026) : « Ma collection », « Analyse » ou « Les deux ». Choix gardé sur l'appareil.
  const BUTS = [['col', 'Ma collection'], ['ana', 'Analyse'], ['deux', 'Les deux']];
  let BUT = 'deux'; try { const b = localStorage.getItem('callit.scanBut'); if (BUTS.some(x => x[0] === b)) BUT = b; } catch (e) { /* stockage indisponible */ }
  const but = () => (iaOk() ? BUT : 'col');
  let NUM = 0;
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const LOf = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L;
  const lu = f => { const i = imgOf(f), r = i && (CTR.iaAll || {})[i]; return !!(r && r.j && !r.err && r.j.visible !== false); };
  const R = () => window.CallItRedresse || {};
  const tel = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const souffle = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  // Changer de face comme le bouton Recto / Verso de l'écran du centrage (redresse.js garde aussi le calage de chaque face)
  function face(f) { if (typeof ctrFace === "function") ctrFace(f); } // ctrFace (app.js) pose un bouton caché si l’écran n’en a pas

  /* ---------- Nouvelle carte ---------- */
  function neuf(key) {
    if (typeof ctrRepart === 'function') ctrRepart();
    CTR.key = key || ''; CTR.first = false; CTR.lang = '';
    SC.files = {}; SC.det = []; SC.busy = ''; SC.recal = '';
  }

  /* ---------- Photo d'une face ---------- */
  async function charger(f, file) {
    if (SC.busy || !file) return;
    SC.busy = f; face(f); render(); await souffle();
    const res = R().chargerAuto ? await R().chargerAuto(file) : { ok: false, err: true };
    SC.busy = '';
    if (res.err) { render(); return; }
    SC.files[f] = file;
    if (res.ok) { if (CTR.img) CTR.okd.add(CTR.img); render(); return; }
    ouvrirCalage(); // coins pas trouvés : la personne cale la carte elle-même
  }
  // Le calage est l'écran de #/analyse (redresse.js) ; en revenant de lui, render() nous ramène ici
  function ouvrirCalage() { SC.recal = CTR.side; location.hash = '#/analyse' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); }
  async function recaler(f) {
    if (SC.busy) return; face(f);
    // Le calage gardé de cette face revient en un instant (redresse.js) : on l'attend avant d'ouvrir l'écran
    for (let k = 0; k < 40 && !(R().recaler && R().recaler()); k++) await new Promise(r => setTimeout(r, 25));
    if (R().ouvert && R().ouvert()) ouvrirCalage();
  }

  // « Traits » : l'écran de la mesure, traits à glisser (demandé par Jérémie le 29/11/2026 : sur une full art, il n'a pas pu
  // les placer, ils étaient validés tout seuls). « Valider les contours » ramène ici.
  async function traits(f) {
    if (SC.busy) return; face(f);
    for (let k = 0; k < 40 && !(CTR.side === f && CTR.img && CTR.L); k++) await new Promise(r => setTimeout(r, 25));
    if (!CTR.img) return;
    CTR.okd.delete(CTR.img); SC.traits = CTR.img; location.hash = '#/centrage';
  }
  // Carte à l'envers sur la photo : un demi-tour, puis la carte est redressée à nouveau
  async function tourner(f) {
    if (SC.busy) return; face(f);
    for (let k = 0; k < 40 && !(R().recaler && CTR.side === f && CTR.img); k++) await new Promise(r => setTimeout(r, 25));
    SC.busy = f; render(); await souffle();
    await new Promise(r => { if (!(R().retourner && R().retourner(r))) r(); });
    SC.busy = ''; if (CTR.img) CTR.okd.add(CTR.img); render();
  }

  /* ---------- Détails : tels quels, 2 000 px au plus, une vignette ; la face se devine aux couleurs ---------- */
  const charge = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
  const lire = file => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
  // Couleurs d'une image en 4 × 4 × 4 cases, normalisées (le dos bleu d'une carte Pokémon se distingue bien de sa face)
  function couleurs(im) {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 48, 48);
    const d = g.getImageData(0, 0, 48, 48).data, h = new Float32Array(64);
    for (let i = 0; i < d.length; i += 4) h[(d[i] >> 6) * 16 + (d[i + 1] >> 6) * 4 + (d[i + 2] >> 6)]++;
    for (let i = 0; i < 64; i++) h[i] /= 48 * 48;
    return h;
  }
  const commun = (a, b) => { let s = 0; for (let i = 0; i < 64; i++) s += Math.min(a[i], b[i]); return s; };
  async function devine(im) {
    const v = imgOf('verso'), r = imgOf('recto'); if (!v || !r) return 'recto';
    try { const h = couleurs(im), [ir, iv] = await Promise.all([charge(r), charge(v)]); return commun(h, couleurs(iv)) > commun(h, couleurs(ir)) ? 'verso' : 'recto'; } catch (e) { return 'recto'; }
  }
  // Type deviné : la carte entière sur la photo = sous la lampe (2 au plus par face), sinon un gros plan. La personne peut changer.
  function devineType(c, f) {
    let entiere = false; try { const d = R().detectCorners && R().detectCorners(c); entiere = !!(d && d.ok); } catch (e) { entiere = false; }
    return entiere && SC.det.filter(x => x.type === 'lampe' && x.face === f).length < 2 ? 'lampe' : 'gros';
  }
  async function ajouter(files) {
    if (SC.busy) return;
    const place = MAXD - SC.det.length; if (place <= 0) { toast(T('Tu as déjà 6 détails : c’est le maximum.')); return; }
    const liste = [...files].slice(0, place); let rate = 0;
    SC.busy = 'det'; render(); await souffle();
    for (const file of liste) {
      try {
        const im = await charge(await lire(file)), W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1, 2000 / Math.max(W, H));
        const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const th = document.createElement('canvas'); th.width = 120; th.height = 120;
        const s2 = Math.max(120 / c.width, 120 / c.height); th.getContext('2d').drawImage(c, (120 - c.width * s2) / 2, (120 - c.height * s2) / 2, c.width * s2, c.height * s2);
        const url = c.toDataURL('image/jpeg', 0.9), f = await devine(c), im2 = await charge(url);
        SC.det.push({ id: 'd' + (++NUM), url, th: th.toDataURL('image/jpeg', 0.85), face: f, type: devineType(im2, f) });
      } catch (e) { rate++; }
    }
    SC.busy = ''; render();
    if (rate) toast(T('Cette photo ne s’ouvre pas. Reprends-la, ou choisis une photo JPEG ou PNG.'));
    if (files.length > liste.length) toast(T('Tu as déjà 6 détails : c’est le maximum.'));
  }
  // Un détail touché : en grand, sa face (recto ou verso), son type (gros plan ou sous la lampe) et « Retirer »
  function voir(i) {
    const x = SC.det[i]; if (!x) return;
    const deux = !!imgOf('verso'), dlg = document.createElement('dialog'); dlg.className = 'ph-view ctr-zv';
    const draw = () => { dlg.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${esc(T('Fermer'))}"><img class="lum-gros-img" src="${x.url}" alt=""></button><div class="ctr-zv-cap scn-cap"><b>${T('Détail {0}', i + 1)}</b>
      ${deux ? `<span class="face" role="group" aria-label="${esc(T('Face de la carte'))}">${FACES.map(f => `<button type="button" data-scf-face="${f}" aria-pressed="${x.face === f}">${T(f === 'recto' ? 'Recto' : 'Verso')}</button>`).join('')}</span>` : ''}
      <span class="face" role="group" aria-label="${esc(T('Type de photo'))}">${[['gros', 'Zoom'], ['lampe', 'Angles']].map(([k, l]) => `<button type="button" data-scf-type="${k}" aria-pressed="${x.type === k}">${T(l)}</button>`).join('')}</span>
      <button type="button" class="linkbtn" data-retirer="1">${T('Retirer')}</button></div></form>`; };
    draw(); document.body.appendChild(dlg); dlg.addEventListener('close', () => { dlg.remove(); render(); });
    dlg.addEventListener('click', e => {
      const fb = e.target.closest('[data-scf-face]');
      if (fb) { e.preventDefault(); x.face = fb.dataset.scfFace; draw(); return; }
      const tb = e.target.closest('[data-scf-type]');
      if (tb) {
        e.preventDefault(); const t = tb.dataset.scfType, f = imgOf('verso') ? x.face : 'recto';
        if (t === 'lampe' && x.type !== 'lampe' && SC.det.filter(z => z.type === 'lampe' && (imgOf('verso') ? z.face : 'recto') === f).length >= 2) { toast(T('2 photos Angles au plus par face.')); return; }
        x.type = t; draw(); return;
      }
      if (e.target.closest('[data-retirer]')) { e.preventDefault(); SC.det.splice(i, 1); dlg.close(); return; }
      if (e.target.closest('.ph-view-in') || e.target === dlg) dlg.close();
    });
    dlg.showModal();
  }

  /* ---------- Le bouton ---------- */
  // Les détails de chaque face (sans verso, tous avec le recto)
  const parFace = () => { const v = !!imgOf('verso'), o = { recto: [], verso: [] }; SC.det.forEach(x => o[v ? x.face : 'recto'].push(x)); return o; };
  const iaOk = () => !!(window.CallItIA && CallItIA.ready());
  // Les détails de la face déjà lus, à l'identique (rien de nouveau : on montre le résultat sans relancer)
  const idsLus = f => { const L = window.CallItLumiere && CallItLumiere.etat(f), d = L && L.fait; return d ? d.ids : ''; };
  const trie = l => [...l.filter(x => x.type === 'lampe').slice(0, 2), ...l.filter(x => x.type !== 'lampe')];
  const ids = (o, f) => trie(o[f]).map(x => x.id).join('-');
  function aRelancer() { const o = parFace(); return FACES.filter(f => imgOf(f) && (!lu(f) || ids(o, f) !== idsLus(f))); }
  function enFile(src) { return fetch(src).then(r => r.blob()).then(b => new File([b], 'carte.jpg', { type: b.type || 'image/jpeg' })); }
  async function scanner() {
    if (SC.busy || !imgOf('recto')) return;
    FACES.forEach(f => { const i = imgOf(f); if (i) CTR.okd.add(i); });
    // « Ma collection » (et toujours sans compte) : la reconnaissance gratuite, puis la carte sûre est ajoutée seule ;
    // pas sûre, la liste « Laquelle est-ce ? » reste pour la choisir (et l'ajouter d'un toucher)
    const mode = but(), fichier = SC.files.recto || await enFile(imgOf('recto'));
    if (mode === 'col') { await runScan(fichier); if (typeof scanState !== 'undefined' && scanState && window.CallItCollection && CallItCollection.ajouteScan) CallItCollection.ajouteScan(scanState); return; }
    // « Les deux » : la carte est ajoutée dès qu'elle est reconnue à coup sûr, pendant l'analyse
    const ajout = mode === 'deux' && aRelancer().length > 0 && window.CallItCollection && CallItCollection.ajouteScan, ajoute = c => ajout && CallItCollection.ajouteScan({ sure: true, results: [c], langs: [] });
    if (ajout && CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key)) ajoute(BYKEY.get(CTR.key));
    const o = parFace(), todo = aRelancer();
    // Photos sous la lampe : recalées sur la photo à plat de leur face (lumiere.js) ; carte pas retrouvée = gros plan
    const prep = { recto: { p: [], g: [] }, verso: { p: [], g: [] } };
    if (todo.length) { SC.busy = 'prep'; render(); await souffle(); }
    if (todo.length) for (const f of FACES) for (const x of trie(o[f])) {
      if (x.type === 'lampe' && prep[f].p.length < 2 && window.CallItLumiere && CallItLumiere.lampe) {
        if (!x.al || x.alPour !== imgOf(f)) { x.al = null; try { const a = await CallItLumiere.lampe(x.url, f); if (a) { a.id = x.id; x.al = a; x.alPour = imgOf(f); } } catch (e) { x.al = null; } }
        if (x.al) { prep[f].p.push(x.al); continue; }
      }
      prep[f].g.push(x);
    }
    SC.busy = '';
    const voirRes = () => { CTR.mode = 'analyser'; location.hash = '#/analyse' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); };
    if (!todo.length) { face('recto'); voirRes(); return; }
    // La carte est déjà analysée (faces lues) : l'Analyse poussée refait les faces qui ont des détails nouveaux
    if (FACES.every(f => !imgOf(f) || lu(f)) && window.CallItLumiere && CallItLumiere.analyser) {
      FACES.forEach(f => { if (!imgOf(f)) return; const d = CallItLumiere.etat(f); d.p = { 1: prep[f].p[0], 2: prep[f].p[1] }; d.g = prep[f].g.map(x => ({ id: x.id, url: x.url, th: x.th, ou: '' })); d.skip = true; });
      CallItLumiere.analyser(); return;
    }
    // Reconnaissance par le dessin pendant l'analyse, pour le nom de la carte (gratuite, sur l'appareil)
    if (!CTR.key && SC.files.recto && window.CallItEmpreinte && typeof PKM !== 'undefined' && PKM) CallItEmpreinte.match(SC.files.recto).then(m => {
      if (m && m.sure && m.list[0] && !CTR.key) { CTR.key = m.list[0].c.key; render(); if (ajout) ajoute(m.list[0].c); }
      else if (ajout && !CTR.key && typeof toastAction === 'function') toastAction(T('Carte pas reconnue : choisis-la pour l’ajouter'), T('Choisir'), () => runScan(fichier));
    }).catch(() => {});
    else if (ajout && !CTR.key && typeof toastAction === 'function') toastAction(T('Carte pas reconnue : choisis-la pour l’ajouter'), T('Choisir'), () => runScan(fichier));
    // On attend l'arrivée sur #/analyse : sinon app.js, en voyant l'adresse déjà réécrite en #/centrage, repasse en « Mesurer »
    face('recto'); const arrive = new Promise(r => { window.addEventListener('hashchange', r, { once: true }); setTimeout(r, 400); });
    SC.lance = true; voirRes(); await arrive; SC.lance = false; // pas de retour ici avant que l'analyse démarre
    ctrIaRun({
      gros: { recto: prep.recto.g.map(x => x.url), verso: prep.verso.g.map(x => x.url) },
      lum: { recto: prep.recto.p.map(x => x.al), verso: prep.verso.p.map(x => x.al) },
      // Les détails lus deviennent les gros plans de l'Analyse poussée : « Gros plan » à côté de « À plat » en touchant un défaut
      fin: (j, r) => {
        const L = window.CallItLumiere, P = prep[j.f]; if (!L || !(P.p.length + P.g.length) || !r || !r.j || r.err) return;
        const d = L.etat(j.f); if (d.img !== j.img) return;
        const gp = Array.isArray(r.j.gros_plans) ? r.j.gros_plans.filter(g => g && typeof g === 'object') : [];
        d.p = { 1: P.p[0], 2: P.p[1] };
        d.g = P.g.map((x, i) => { const g = gp.find(z => +z.n === i + 1); return { id: x.id, url: x.url, th: x.th, ou: g && g.ou ? String(g.ou).slice(0, 60) : '', box: g && isFinite(g.x) && isFinite(g.y) && isFinite(g.l) ? { x: +g.x, y: +g.y, l: +g.l, h: isFinite(g.h) ? +g.h : +g.l * 88 / 63 } : null }; });
        d.skip = true; d.fait = { ids: [...P.p, ...d.g].map(x => x.id).join('-'), avant: null, apres: null, lum: r.lum || 0, gros: r.gros || 0, at: Date.now() };
      },
    });
  }

  /* ---------- L'écran ---------- */
  const CAM = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const IMG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/></svg>';
  const LAMPE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h8"/><path d="M8 21l2.6-7.2 4.4-3.3"/><path d="M13.2 6.4l3.6-2.9 3.9 4.9-3.6 2.9z"/></svg>';
  const CARTE = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/></svg>';
  function bloc(f) {
    const img = imgOf(f), busy = SC.busy === f, off = SC.busy ? ' disabled' : '';
    const choix = `<span class="scn-acts">${tel() ? `<label class="scn-b">${CAM} ${T('Photo')}<input type="file" accept="image/*" capture="environment" class="sr" data-scface="${f}"${off}></label>` : ''}<label class="scn-b">${IMG} ${T(tel() ? 'Choisir' : 'Choisir une photo')}<input type="file" accept="image/*" class="sr" data-scface="${f}"${off}></label></span>`;
    const slot = busy ? '<span class="lum-spin" aria-hidden="true"></span>' : img ? `<img src="${img}" alt=""><button type="button" class="scn-tourne" data-sc="tourne" data-v="${f}" aria-label="${T('Retourner')}" title="${T('Retourner')}"${off}>↻</button><span class="scn-ok" aria-hidden="true">✓</span>` : `<span class="scn-vide">${CARTE}${choix}</span>`;
    const fait = img && !busy ? `<span class="scn-acts row2"><button type="button" class="scn-b soft" data-sc="recaler" data-v="${f}"${off}>${T('Recaler')}</button><button type="button" class="scn-b soft" data-sc="traits" data-v="${f}"${off}>${T('Traits')}</button><label class="scn-b soft">${T('Changer')}<input type="file" accept="image/*" class="sr" data-scface="${f}"${off}></label></span>` : '';
    return `<div class="scn-face"><div class="scn-h"><b>${T(f === 'recto' ? 'Recto' : 'Verso')}</b>${f === 'verso' ? `<span>${T('Facultatif')}</span>` : ''}</div><div class="scn-slot${img && !busy ? ' plein' : ''}">${slot}</div>${fait}</div>`;
  }
  function details() {
    const n = SC.det.length, busy = SC.busy === 'det', off = SC.busy ? ' disabled' : '', v = !!imgOf('verso');
    const ths = SC.det.map((x, i) => `<button type="button" class="scn-th" data-sc="voir" data-i="${i}" aria-label="${esc(T('Détail {0}', i + 1))}"${off}><img src="${x.th}" alt="">${v ? `<small>${x.face === 'verso' ? 'V' : 'R'}</small>` : ''}${x.type === 'lampe' ? `<i class="scn-lampe" aria-label="${esc(T('Angles'))}">${LAMPE}</i>` : ''}</button>`).join('');
    const plus = busy ? '<span class="scn-th scn-plus"><span class="lum-spin" aria-hidden="true"></span></span>'
      : n < MAXD ? `<label class="scn-th scn-plus" aria-label="${esc(T('Ajouter'))}"><span aria-hidden="true">+</span><input type="file" accept="image/*" multiple class="sr" data-scdet="1"${off}></label>` : '';
    const vides = Array.from({ length: Math.max(0, MAXD - n - 1) }, () => '<span class="scn-th scn-libre"></span>').join('');
    return `<div class="scn-det"><div class="between"><div class="scn-h"><b>${T('Détails')}</b><span>${T('Facultatif')}</span></div><span class="small">${T('{0} sur {1}', n, MAXD)}</span></div>
      <div class="scn-ths">${ths}${plus}${vides}</div><span class="small">${T('Zoom : de près. Angles : sous une lampe de côté.')}</span></div>`;
  }
  function bouton() {
    const r = imgOf('recto'), off = SC.busy ? ' disabled' : '';
    if (SC.busy === 'prep') return `<div class="scn-go"><button type="button" class="btn primary" disabled>${T('Préparation…')}</button></div>`;
    if (!r) return `<div class="scn-go"><button type="button" class="btn primary" disabled>${T('Scanner la carte')}</button><span class="small">${T('Ajoute au moins le recto.')}</span></div>`;
    if (!iaOk()) return `<div class="scn-go"><button type="button" class="btn primary" data-sc="go"${off}>${T('Scanner la carte')}</button><span class="small">${T('État et note : compte gratuit.')} <button type="button" class="linkbtn" data-act="ctrcompte">${T('Créer mon compte')}</button></span></div>`;
    const m = but(), deja = m !== 'col' && !aRelancer().length;
    const txt = deja ? T('Déjà analysée.') : T(m === 'col' ? 'Carte et cote, ajoutée à ta collection.' : m === 'ana' ? 'Carte, état et note.' : 'État et note, carte ajoutée à ta collection.');
    return `<div class="scn-but"><span class="face" role="group" aria-label="${esc(T('Après le scan'))}">${BUTS.map(([k, l]) => `<button type="button" data-scbut="${k}" aria-pressed="${m === k}"${off}>${T(l)}</button>`).join('')}</span></div>
      <div class="scn-go"><button type="button" class="btn primary" data-sc="go"${off}>${T(deja ? 'Voir le résultat' : 'Scanner la carte')}</button><span class="small">${txt}</span></div>`;
  }
  function view() {
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
    return `<div class="top top-start">${backBtn()}<h1 class="title">${T('Scanner une carte')}</h1></div>
    <div class="pad stack scn" style="gap:12px">
      ${c ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${esc(numLabel(c))}</div>` : ''}
      <div hidden>${FACES.map(f => `<button type="button" data-act="ctrside" data-v="${f}" tabindex="-1"></button>`).join('')}</div>
      <div class="scn-faces">${bloc('recto')}${bloc('verso')}</div>
      ${details()}
      ${bouton()}
    </div>${tabs('')}`;
  }

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    const n = e.target.closest && e.target.closest('[data-scneuf]'); if (n) { neuf(''); if (route() === 'scanner') render(); return; } // « Une carte » de la fenêtre du scan
    const bb = e.target.closest && e.target.closest('[data-scbut]');
    if (bb && route() === 'scanner') { BUT = bb.dataset.scbut; try { localStorage.setItem('callit.scanBut', BUT); } catch (er) { /* stockage indisponible */ } render(); return; }
    const t = e.target.closest && e.target.closest('[data-sc]'); if (!t || route() !== 'scanner') return;
    const a = t.dataset.sc;
    if (a === 'recaler') recaler(t.dataset.v);
    else if (a === 'tourne') tourner(t.dataset.v);
    else if (a === 'voir') voir(+t.dataset.i);
    else if (a === 'traits') traits(t.dataset.v);
    else if (a === 'go') scanner();
  });
  document.addEventListener('change', e => {
    const i = e.target; if (!i || !i.files || !i.files.length || route() !== 'scanner') return;
    if (i.dataset.scface) { const f = i.files[0]; i.value = ''; charger(i.dataset.scface, f); }
    else if (i.dataset.scdet) { const fs = [...i.files]; i.value = ''; ajouter(fs); }
  });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    // #/analyse devient #/centrage au premier rendu (app.js) : « Analyser la carte » = #/centrage en mode analyser
    const r = route(), ana = r === 'analyse' || r === 'analysis' || (r === 'centrage' && CTR.mode === 'analyser');
    if (r === 'scanner' && typeof DB !== 'undefined' && DB) {
      const key = param('carte'); if (key && key !== CTR.key) neuf(key);
      if (R().fermer) R().fermer(); // calage laissé par un retour arrière : on le rouvre avec « Recaler »
      SC.recal = ''; if (SC.traits && CTR.img === SC.traits) CTR.okd.add(SC.traits); SC.traits = ''; CTR.mode = 'scanner';
      document.body.dataset.face = typeof G === 'function' && G() ? 'galerie' : 'marche';
      app.innerHTML = view(); document.title = T('Scanner une carte') + ' · CallIt!';
      return;
    }
    // Retour de « Traits » : contours validés (ou une autre photo) → retour au Scanner
    if (SC.traits && r === 'centrage') { if (CTR.img !== SC.traits || CTR.okd.has(SC.traits)) { SC.traits = ''; if (typeof goingBack !== 'undefined') goingBack = true; history.back(); return; } }
    else if (SC.traits && r !== 'centrage') { if (!CTR.okd.has(SC.traits)) CTR.okd.add(SC.traits); SC.traits = ''; }
    if (ana) {
      // Retour du calage ouvert depuis cet écran
      if (SC.recal && !(R().ouvert && R().ouvert())) { if (CTR.img) CTR.okd.add(CTR.img); SC.recal = ''; if (typeof goingBack !== 'undefined') goingBack = true; history.back(); return; }
      // « Analyser la carte » avant le résultat : les photos se prennent sur cet écran (une autre carte demandée : on repart de zéro)
      const key = param('carte'); if (key && CTR.key && key !== CTR.key) neuf(key);
      const lue = FACES.some(f => { const i = imgOf(f); return i && ((CTR.iaAll || {})[i] || (f === CTR.side && CTR.ia)); });
      if (!lue && !SC.recal && !SC.lance && !(R().ouvert && R().ouvert())) { location.replace('#/scanner' + (key || CTR.key ? '?carte=' + encodeURIComponent(key || CTR.key) : '')); return; }
    }
    baseRender(keepFocus);
  };
  // Depuis le résultat du scan (« Analyser son état ») : la même photo devient le recto
  window.CallItScanner = {
    SC, neuf,
    depuisScan(file, key) { neuf(key); location.hash = '#/scanner' + (key ? '?carte=' + encodeURIComponent(key) : ''); setTimeout(() => charger('recto', file), 80); },
  };
  if (route() === 'scanner') render();
})();
