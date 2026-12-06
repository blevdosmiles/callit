/* CallIt! · Scanner mon album (scan en rafale) : on photographie ses cartes l'une après l'autre avec le bouton vert,
   sans attendre ; les photos sont lues en fond, l'une après l'autre (dessin de la carte, puis texte si besoin).
   Le bouton de scan propose d'abord « Une carte » (photo, puis fiche et centrage) ou « Mon album » (cet écran).
   Avant de commencer : langue et état par défaut, et ce qu'il faudra vérifier à la fin.
   Chaque carte reconnue avec certitude s'ajoute à la session (sa cote s'affiche, le total monte) ; les autres photos vont
   dans « À vérifier ». À la fin, on confirme ou corrige ces photos, on relit la liste, puis on ajoute tout à sa collection
   en un geste. Rien n'est ajouté à la collection sans ce dernier geste.
   La lecture se fait dans le téléphone : aucune image n'est envoyée. Les photos de la galerie rejoignent la même file.
   Fichier séparé de app.js : il réutilise ses fonctions (getOcr, matchScan, ownValue, cimg, collection…) et s'ajoute au routeur. */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof matchScan !== 'function') return;

  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const isScan = () => route() === 'scan';

  /* ---------- La session, gardée sur l'appareil (rien n'est perdu si la page se recharge) ---------- */
  // « Me demander l'état des cartes à 5 € ou plus » est coché d'office (modèle d'écran du 27/11/2026)
  const SS = Object.assign({ items: [], cond: 'NM', lang: '', askLang: false, askCond: true }, load('scanSession', {}));
  if (!Array.isArray(SS.items)) SS.items = [];
  if (!Array.isArray(SS.checks)) SS.checks = [];
  const saveS = () => save('scanSession', { items: SS.items, checks: SS.checks, shots: SS.shots || 0, cond: SS.cond, lang: SS.lang, askLang: SS.askLang, askCond: SS.askCond });
  let seq = 0;
  const newId = () => Date.now().toString(36) + (seq++ % 46656).toString(36).padStart(3, '0') + Math.random().toString(36).slice(2, 4);
  const live = () => SS.items.filter(it => BYKEY.has(it.key));
  // Valeur d'un exemplaire de la session : la même règle que la collection (cote, état, langue), dans la devise affichée
  const valOf = it => { const c = BYKEY.get(it.key), e = c && ownValue({ lang: it.lang, cond: it.cond || SS.cond, rev: false, grader: '' }, c); return e ? e.u : null; };
  const total = () => live().reduce((s, it) => s + (valOf(it) || 0), 0);
  const nCards = n => (n > 1 ? n + ' cartes' : n + ' carte'); // traduit à l'affichage (i18n.js)
  const langName = l => tr(LANG[l] ? LANG[l].name : l);

  /* ---------- État de l'écran ---------- */
  const ASK_MIN = 5; // euros
  const V = { askC: false, ask: null, gone: 0, view: 'setup', stream: null, err: '', busy: false, on: false, hint: '', again: null, photos: 0, pop: null, popT: 0 };
  let root = null;

  /* ---------- Caméra ---------- */
  async function startCam() {
    if (V.stream || V.view !== 'cam') return;
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { V.err = 'nocam'; drawCam(); return; }
    try {
      V.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { V.err = e && e.name === 'NotAllowedError' ? 'refus' : 'nocam'; drawCam(); return; }
    if (!isScan() || V.view !== 'cam') { stopCam(); return; }
    V.err = '';
    const vid = root && root.querySelector('#sc-video');
    if (vid) { vid.srcObject = V.stream; vid.play().catch(() => {}); }
    drawCam();
    getOcr().catch(() => {}); // le lecteur se charge pendant qu'on cadre la première carte
  }
  function stopCam() {
    V.on = false;
    if (V.stream) { V.stream.getTracks().forEach(t => t.stop()); V.stream = null; }
  }

  // Image du cadre (la carte), agrandie et en niveaux de gris, prête à être lue
  function grabFrame(color) {
    const vid = root && root.querySelector('#sc-video'), fr = root && root.querySelector('.sc-frame');
    if (!vid || !fr || !vid.videoWidth) return null;
    const vb = vid.getBoundingClientRect(), fb = fr.getBoundingClientRect();
    const s = Math.max(vb.width / vid.videoWidth, vb.height / vid.videoHeight); // la vidéo remplit son cadre (object-fit: cover)
    const ox = (vb.width - vid.videoWidth * s) / 2, oy = (vb.height - vid.videoHeight * s) / 2;
    const m = 0.06 * fb.width; // un peu de marge autour du cadre : la carte n'y est jamais pile
    let sx = (fb.left - vb.left - m - ox) / s, sy = (fb.top - vb.top - m - oy) / s, sw = (fb.width + 2 * m) / s, sh = (fb.height + 2 * m) / s;
    sx = Math.max(0, sx); sy = Math.max(0, sy); sw = Math.min(vid.videoWidth - sx, sw); sh = Math.min(vid.videoHeight - sy, sh);
    if (sw < 20 || sh < 20) return null;
    const k = Math.min(2.2, 1400 / sh), cv = document.createElement('canvas');
    cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    const g = cv.getContext('2d'); if (!color) g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(vid, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }

  /* ---------- Rafale (04/12/2026, idée vue chez un concurrent, maquette validée par Jérémie) ----------
     On appuie sur le bouton : la photo est gardée et on passe tout de suite à la carte suivante. Les photos sont lues en
     fond, l'une après l'autre (même lecture que les photos de la galerie). Rien n'est demandé pendant la prise : les cartes
     sûres vont dans la liste, les autres dans « À vérifier » à la fin. Les photos restent dans le téléphone. */
  const MAX_PHOTOS = 100;
  const Q = []; // photos qui attendent d'être lues (mémoire seulement)
  let working = false;
  const pending = () => Q.length;
  const left = () => Math.max(0, MAX_PHOTOS - (SS.shots || 0));
  // Petite vignette (gardée avec les photos à vérifier, ~5 Ko)
  function thumbOf(src) {
    const w = 120, h = Math.round(w * src.height / src.width), cv = document.createElement('canvas');
    cv.width = w; cv.height = h; cv.getContext('2d').drawImage(src, 0, 0, w, h);
    return cv.toDataURL('image/jpeg', 0.7);
  }
  function enqueue(blob, th) {
    SS.shots = (SS.shots || 0) + 1; saveS();
    Q.push({ id: newId(), n: SS.shots, blob, th });
    V.last = th;
    work();
  }
  // Le bouton : la carte dans le cadre, en couleur, gardée telle quelle
  function shoot() {
    if (!left()) { V.hint = 'Maximum ' + MAX_PHOTOS + ' photos par session : termine et vérifie avant de continuer.'; drawHint(); return; }
    const cv = grabFrame(true); if (!cv) return;
    const th = thumbOf(cv);
    cv.toBlob(b => { if (b) { enqueue(b, th); V.flash = Date.now(); drawCam(); } }, 'image/jpeg', 0.9);
    try { navigator.vibrate && navigator.vibrate(20); } catch (e) {}
  }
  // Photos de la galerie : elles rejoignent la même file, on peut continuer à photographier pendant la lecture
  async function fromPhotos(files) {
    files = [...files].filter(f => /^image\//.test(f.type || 'image/'));
    const n = Math.min(files.length, left());
    if (files.length > n) V.hint = 'Maximum ' + MAX_PHOTOS + ' photos par session : ' + n + ' photos gardées.';
    for (const f of files.slice(0, n)) {
      let th = '';
      try { const cv = await prepThumb(f); th = thumbOf(cv); } catch (e) {}
      enqueue(f, th);
    }
    draw();
  }
  function prepThumb(file) {
    return new Promise((ok, ko) => { const img = new Image(); img.onload = () => { URL.revokeObjectURL(img.src); ok(img); }; img.onerror = ko; img.src = URL.createObjectURL(file); });
  }
  /* Une photo ne bloque plus les suivantes (06/12/2026 : 5 photos restées « en cours de lecture » sur le téléphone de Jérémie).
     Au-delà de LIMITE, la photo passe dans « À vérifier » et la lecture continue. Si c'est la lecture du texte qui coince,
     les photos suivantes de la session se contentent du dessin. Relevé anonyme de l'étape qui a coincé : scan-album/… */
  const LIMITE = 25000;
  let sansTexte = false;
  function releve(quoi, etape) {
    try { if (window.goatcounter && goatcounter.count) goatcounter.count({ path: ('scan-album/' + quoi + '/' + etape).slice(0, 200), title: '', event: true }); } catch (e) { /* rien */ }
  }
  async function work() {
    if (working) return; working = true;
    getOcr().catch(() => {});
    while (Q.length) {
      const job = Q[0]; job.run = true; job.etape = 'debut'; refresh();
      let minuteur = null;
      const delai = new Promise((ok, ko) => { minuteur = setTimeout(() => ko(new Error('delai')), LIMITE); });
      try { await Promise.race([readJob(job), delai]); } catch (e) {
        const bloque = e && e.message === 'delai';
        if (!job.fini) {
          job.fini = true;
          if (bloque && /^(texte|code)/.test(job.etape)) sansTexte = true;
          releve(bloque ? 'bloque' : 'erreur', job.etape + (bloque ? '' : '/' + String(e && (e.name || e.message) || '').replace(/[^A-Za-z]/g, '').slice(0, 30)));
          // Le dessin a déjà trouvé la carte (ou ses éditions) : on les propose quand même
          let cs = []; try { cs = job.im ? candidates({ results: [] }, job.im, '').map(x => x.key) : []; } catch (e2) { cs = []; }
          toCheck(job, cs, '');
        }
      }
      clearTimeout(minuteur);
      Q.shift(); refresh();
    }
    working = false; refresh();
  }
  async function readJob(job) {
    job.etape = 'dessin';
    // Lecture du code du set : 8 s au plus (sur certains téléphones le lecteur de texte ne répond pas, 06/12/2026)
    const imP = drawing(job.blob).then(im => {
      job.im = im; if (sansTexte || !(im && im.sure && im.group.length > 1)) return im;
      job.etape = 'code';
      return Promise.race([parCode(job.blob, im), wait(8000).then(() => { sansTexte = true; releve('lent', 'code'); return im; })]);
    });
    const im0 = await imP;
    let text = '';
    // Dessin très net : pas besoin de lire le texte (plusieurs secondes)
    if (!sansTexte && !(im0 && im0.sure && im0.group.length === 1 && im0.best <= 36 && im0.gap >= 20)) {
      job.etape = 'texte-lecteur';
      const [cv, w] = await Promise.all([prepImage(job.blob), getOcr()]);
      job.etape = 'texte-lecture';
      const { data } = await w.recognize(cv); text = data.text || '';
    }
    job.etape = 'tampon';
    const mt = matchScan(text);
    let m = typeof fuseScan === 'function' ? fuseScan(mt, im0) : mt;
    m = await tampon(job.blob, m);
    if (job.fini) return; // trop tard : la photo est déjà dans « À vérifier »
    job.fini = true;
    const c = m.sure && m.results[0];
    if (c && !c.x) { add(c, langFor(c, m, text), job.n); return; }
    // Dessin sûr mais plusieurs éditions (même carte en japonais et en français…) : on ajoute tout de suite celle de la langue
    // de la session plutôt que de la mettre « À vérifier » (06/12/2026, Jérémie : « avant il reconnaissait direct et il ajoutait »).
    const cs = candidates(m, im0, text);
    const ed = im0 && im0.sure && im0.how === 'carte' && editionDe(cs, im0);
    if (ed) { add(ed, langFor(ed, m, text), job.n); return; }
    toCheck(job, cs.map(x => x.key), text);
  }
  // Région de la session : langue choisie, sinon celle des cartes déjà ajoutées, sinon celle de l'image la plus proche
  function editionDe(cs, im) {
    if (!cs.length) return null;
    let reg = SS.lang ? (ASIA.has(SS.lang) ? 'ja' : 'en') : '';
    if (!reg) {
      const n = { ja: 0, en: 0 };
      for (const it of SS.items) { const k = String(it.key || ''); if (/^ja:/.test(k) || ASIA.has(it.lang)) n.ja++; else n.en++; }
      reg = n.ja > n.en ? 'ja' : n.en > n.ja ? 'en' : (im.list[0] && im.list[0].c.set && im.list[0].c.set.reg) || '';
    }
    const xs = reg ? cs.filter(c => c.set && c.set.reg === reg) : cs;
    return xs[0] || cs[0];
  }
  /* Tampon anniversaire (Collection Classique 25 ans / 30 ans) : même dessin et même numéro que l'originale (Lugia Cristal
     Aquapolis), seul le Pikachu aux joues « 25 »/« 30 » les sépare. Même règle que le scan d'une carte (runScan, 4/12/2026). */
  async function tampon(blob, m) {
    if (typeof scanTampons !== 'function' || !window.CallItTampon || !m.results.length) return m;
    const estTp = c => c && c.set && TAMPON_SETS.has(c.set.id), top = m.results[0];
    const tp = scanTampons(top), repli = estTp(top) && m.results.some(x => !estTp(x));
    if (!tp.length && !repli) return m;
    let vu = null; try { vu = await CallItTampon.vu(blob); } catch (e) { vu = null; }
    const seen = !!(vu && vu.score >= 1);
    if (tp.length && seen) return { ...m, results: [...tp, ...m.results.filter(x => !tp.includes(x))], sure: tp.length === 1, tp: true };
    if (tp.length) return { ...m, results: [...new Set([top, ...tp, ...m.results])], tp: true };
    if (!seen) { const o = m.results.filter(x => !estTp(x)); return { ...m, results: [o[0], ...m.results.filter(estTp), ...o.slice(1)], sure: false, tp: true }; }
    return m;
  }
  function toCheck(job, cands, text) {
    if (!Array.isArray(SS.checks)) SS.checks = [];
    SS.checks.push({ id: job.id, n: job.n, th: job.th || '', cands, text: String(text || '').slice(0, 400) });
    saveS();
  }
  // Après chaque photo lue : l'écran ouvert se met à jour (la caméra sans couper la vidéo)
  function refresh() { if (!root || !isScan()) return; if (V.view === 'cam') drawCam(); else if (V.view === 'fin') draw(); }
  // Combien d'exemplaires de cette carte j'ai déjà : dans ma collection
  const inCol = c => collection.reduce((n, x) => n + (x.key === c.key ? (+x.qty || 1) : 0), 0);
  function add(c, lang, n) {
    const it = { id: newId(), key: c.key, lang, cond: SS.cond, at: Date.now(), n: n || 0 };
    SS.items.push(it); saveS();
    V.pop = { name: cardName(c), v: valOf(it) }; V.popT = Date.now();
    return it;
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* Même illustration dans plusieurs éditions (ou réimpressions sans image, M2a, MC…) : on lit seulement la petite zone du
     code (« M2a 070/193 ») ; une seule édition qui correspond → le dessin ne désigne plus qu'elle (30/11/2026). */
  async function parCode(src, im) {
    if (!im || !im.sure || !im.group || typeof scanCode !== 'function') return im;
    const eds = [...im.group, ...(typeof scanSoeurs === 'function' ? scanSoeurs(im.group) : [])]; if (eds.length < 2) return im;
    try {
      const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
      const c = blob && await scanCode(blob, eds);
      if (c) return { ...im, group: [c], list: [{ c, d: im.best }, ...im.list.filter(x => x.c !== c)], gap: Math.max(im.gap, 20) };
    } catch (e) { /* on garde le dessin seul */ }
    return im;
  }

  /* ---------- Une lecture → une carte ajoutée (ou un conseil) ---------- */
  // Mots imprimés sur toutes les cartes d'une langue (faiblesse, retraite…) : ils trahissent la langue même quand le nom
  // du Pokémon est identique (« Charmander » en anglais et en italien). Le texte est lu sans accents.
  const MARKS = { en: /\b(weakness|retreat)\b/, fr: /\b(faiblesse|retraite)\b/, de: /(schwache|ruckzug|riickzug)/, it: /\b(debolezza|ritirata)\b/, es: /\b(debilidad|retirada)\b/, pt: /\b(fraqueza|recuo)\b/ };
  function langFor(c, m, text) {
    const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
    if (SS.lang && langs.includes(SS.lang)) return SS.lang; // la langue choisie en haut de l'écran
    const t = norm(text || ''), seen = langs.filter(l => MARKS[l] && MARKS[l].test(t));
    if (seen.length === 1) return seen[0];
    const read = (m.langs || []).filter(l => langs.includes(l)), pref = prefLang(c);
    return !read.length || read.includes(pref) ? pref : read[0];
  }
  // Reconnaissance par le dessin (empreinte.js) : null si elle n'est pas là ou coupée
  const drawing = src => src && window.CallItEmpreinte && CallItEmpreinte.on() ? CallItEmpreinte.match(src).catch(() => null) : Promise.resolve(null);
  // Cartes possibles quand on n'est pas sûr : celles au même dessin (réimpressions : même carte dans un autre set ou une autre
  // langue), sinon les plus proches, puis celles du texte. Seulement dans les langues que je collectionne (Réglages) ; les cartes
  // de la région de la carte d'abord (texte occidental lu : « Weakness », « Faiblesse »… sinon carte asiatique).
  function candidates(m, im, text) {
    let xs = [];
    if (im && im.how === 'carte' && im.best <= CallItEmpreinte.SURE_MAX) xs = im.sure ? im.group.slice() : im.list.filter(x => x.d <= im.best + 4).map(x => x.c);
    // + les réimpressions au même dessin sans image (M2a, MC…), que le dessin seul ne voit pas (30/11/2026)
    if (typeof scanSoeurs === 'function') xs = [...xs, ...scanSoeurs(xs)];
    if (m.tp) xs = [...m.results.slice(0, 4), ...xs]; // tampon regardé : son ordre d'abord
    xs = [...new Set([...xs, ...m.results.slice(0, 4)])].filter(c => !c.x && (!c.langs.length || visibleLangs(c).length));
    // Kana ou kanji lus : carte japonaise, même si quelques lettres latines ont été lues aussi (30/11/2026)
    const kana = /[\u3040-\u30ff\u4e00-\u9faf]{2}/.test(String(text || ''));
    const west = !kana && WEST_WORDS.test(norm(text || '')), reg = SS.lang ? (ASIA.has(SS.lang) ? 'ja' : 'en') : kana ? 'ja' : west ? 'en' : (String(text || '').trim() ? 'ja' : '');
    if (reg) xs.sort((a, b) => (b.set.reg === reg) - (a.set.reg === reg));
    // numéro « 102/193 » lu : cette édition d'abord
    if (typeof scanNumLu === 'function') xs.sort((a, b) => scanNumLu(b, text) - scanNumLu(a, text));
    return xs.slice(0, 6);
  }
  /* ---------- L'état d'une carte : définitions, comment vérifier, exemples (page #/etats) ---------- */
  // Pour chaque état : la carte décrite point par point, et ce que ça change pour une gradation (ordres de grandeur, pas une promesse).
  // Le résumé (sum) reprend les définitions de l'outil de vente (vendre.js). Part de la cote Near Mint : OWN_COND_K (app.js).
  const COND_GUIDE = {
    MT: { sum: 'Parfaite, comme sortie du booster : aucun défaut, même de près.',
      pts: [['Coins', 'Parfaitement pointus, les quatre.'], ['Bords', 'Aucun point blanc, ni au recto ni au verso.'], ['Surface', 'Aucune rayure, même en inclinant la carte sous la lampe.'], ['Plis', 'Aucun.']],
      grade: 'Candidate à un 10 si le centrage est bon aussi. À faire grader seulement si la carte vaut cher ou est très rare.' },
    NM: { sum: 'Presque parfaite : au plus un ou deux défauts minuscules, comme un petit point blanc sur un bord.',
      pts: [['Coins', 'Pointus. Au plus un coin à peine touché.'], ['Bords', 'Un ou deux points blancs minuscules au maximum, souvent au dos.'], ['Surface', 'Rien à l’œil nu. Au plus une rayure très fine en inclinant.'], ['Plis', 'Aucun, rien de froissé.']],
      grade: 'Plutôt un 8 ou un 9 : dès qu’il y a un point blanc, le 10 devient rare. À faire grader seulement si la carte vaut cher ou est très rare.' },
    EX: { sum: 'Petits défauts visibles : bords ou coins un peu blanchis, légères rayures. Aucun pli.',
      pts: [['Coins', 'Un ou plusieurs coins un peu blanchis ou émoussés.'], ['Bords', 'Plusieurs points blancs, visibles sans chercher.'], ['Surface', 'Quelques rayures légères qui se voient en inclinant.'], ['Plis', 'Aucun.']],
      grade: 'Plutôt un 6 ou un 7. Grader coûte au moins 35 à 40 € : seulement pour une carte très chère ou très rare.' },
    GD: { sum: 'Usure nette : coins et bords blanchis, rayures sur la surface. Aucun pli.',
      pts: [['Coins', 'Blanchis et un peu arrondis.'], ['Bords', 'Des points blancs sur presque tout le tour.'], ['Surface', 'Rayures visibles à l’œil nu, la carte brille moins.'], ['Plis', 'Aucun.']],
      grade: 'Autour de 4 ou 5. Pas rentable, sauf pour une carte très chère ou très rare.' },
    LP: { sum: 'Bien jouée : forte usure, petit pli ou marque possibles.',
      pts: [['Coins', 'Usés, parfois un peu abîmés.'], ['Bords', 'Usure tout le tour, petites éraflures.'], ['Surface', 'Rayures et petites marques.'], ['Plis', 'Un petit pli ou une petite marque possible.']],
      grade: 'Autour de 2 à 4. À ne pas faire grader, sauf pour une carte très chère ou très rare, comme une ancienne carte recherchée.' },
    PL: { sum: 'Très jouée : plis, marques, salissures. La carte reste entière.',
      pts: [['Coins', 'Très usés.'], ['Bords', 'Très usés, parfois abîmés.'], ['Surface', 'Salissures, traces de doigts, rayures marquées.'], ['Plis', 'Un ou plusieurs plis bien visibles.']],
      grade: 'À ne pas faire grader.' },
    PO: { sum: 'Abîmée : gros pli, déchirure, trace d’eau ou écriture.',
      pts: [['Coins', 'Abîmés ou arrachés.'], ['Bords', 'Abîmés, parfois déchirés.'], ['Surface', 'Tache d’eau, écriture, autocollant ou carte gondolée.'], ['Plis', 'Gros pli ou carte pliée en deux.']],
      grade: 'À ne pas faire grader.' }
  };
  const condName = k => (CONDS.find(x => x[0] === k) || ['', k])[1];
  const pctNM = k => Math.round((OWN_COND_K[k] || 1) * 100);
  let GSEL = 'NM';
  // Petits dessins des quatre points à regarder
  const PT_ICON = {
    Coins: '<path d="M5 19V9a4 4 0 0 1 4-4h10"/><circle cx="9" cy="9" r="1.6" fill="currentColor" stroke="none"/>',
    Bords: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 3.5v17" stroke-dasharray="1.5 2.5"/>',
    Surface: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8 15l4-6M11 16l3-4.5"/>',
    Plis: '<path d="M5 4h14v16H5z"/><path d="M5 13l14-5"/>'
  };
  const ptIcon = k => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PT_ICON[k] || ''}</svg>`;
  // Verdict de gradation en deux mots, et sa couleur (ok : vert, bof : ambre, non : gris)
  // Dégradé du meilleur état (vert) au pire (rouge)
  const COND_COL = { MT: '#0a7a44', NM: '#368439', EX: '#8aa833', GD: '#c99a12', LP: '#d9761f', PL: '#cc4b2e', PO: '#a8261d' };
  // Texte posé sur la couleur de l'état : blanc sur les teintes foncées, noir sur les claires (contraste 4,5:1 au moins)
  const COND_TXT = { EX: '#16161a', GD: '#16161a', LP: '#16161a' };
  const VERDICT = { MT: ['Vise le 10', 'ok'], NM: ['Plutôt 8 ou 9', 'ok'], EX: ['Rarement rentable', 'bof'], GD: ['Pas rentable', 'bof'], LP: ['À ne pas grader', 'non'], PL: ['À ne pas grader', 'non'], PO: ['À ne pas grader', 'non'] };
  function guideHtml() {
    const g = COND_GUIDE[GSEL], pct = pctNM(GSEL), [vt, vc] = VERDICT[GSEL];
    return `<div class="sc-gbar" role="tablist">${CONDS.map(([k, n]) => `<button class="sc-gtab ${k === GSEL ? 'on' : ''}" style="--c:${COND_COL[k]};--t:${COND_TXT[k] || '#fff'}" role="tab" aria-selected="${k === GSEL}" aria-label="${esc(n)}" title="${esc(n)}" data-sc="gsel" data-v="${k}">${k}</button>`).join('')}</div>
    <div class="sc-gcard">
      <div class="sc-ghead"><div class="sc-gname"><i style="--c:${COND_COL[GSEL]};--t:${COND_TXT[GSEL] || '#fff'}">${GSEL}</i><b>${esc(condName(GSEL))}</b></div><span>${esc(tr(g.sum))}</span></div>
      <div class="sc-gval"><div class="between small"><span>${esc(tr('Valeur'))}</span><b>${esc(pct >= 100 ? tr('La cote de référence') : F('≈ {0} % de la cote Near Mint', pct))}</b></div><div class="sc-meter"><span style="width:${pct}%;background:${COND_COL[GSEL]}"></span></div></div>
      <div class="sc-gpts">${g.pts.map(([t, d]) => `<div class="sc-gpt"><div class="sc-gpt-h">${ptIcon(t)}<b>${esc(tr(t))}</b></div><span>${esc(tr(d))}</span></div>`).join('')}</div>
      <div class="sc-gverdict ${vc}"><div class="sc-gverdict-h"><span class="small">${esc(tr('Gradation'))}</span><b>${esc(tr(vt))}</b></div><span>${esc(tr(g.grade))}</span></div>
    </div>
    <div class="sc-ghow"><b>${esc(tr('Pour vérifier'))}</b><span>${esc(tr('Pose la carte sous une lampe, recto puis verso, et incline-la doucement : les rayures et les plis apparaissent dans le reflet.'))}</span><span>${esc(tr('En cas de doute entre deux états, choisis le moins bon.'))}</span><span>${esc(tr('Le centrage ne compte pas dans l’état sur Cardmarket, mais il compte beaucoup pour une gradation.'))} <a href="#/centrage">${esc(tr('Mesurer le centrage'))}</a></span></div>`;
  }
  function viewEtats() {
    return `<div class="sc"><div class="top">${backBtn()}<h1 class="title sc-gtitle">${esc(tr('L’état d’une carte'))}</h1></div><div class="pad stack" style="gap:6px"><div class="sc-guidebox stack"
 style="gap:12px">${guideHtml()}</div></div></div>`;
  }
  function openGuide() {
    const d = document.createElement('dialog'); d.className = 'sheet sc-guide';
    d.innerHTML = `<div class="sheet-in"><div class="between"><b style="font-size:var(--t-l)">${esc(tr('L’état d’une carte'))}</b><button class="iconbtn" data-close aria-label="${esc(tr('Fermer'))}">${X}</button></div><div class="sc-guidebox stack" style="gap:12px">${guideHtml()}</div></div>`;
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]') || e.target.closest('a')) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); d.showModal();
  }
  window.CallItEtats = { guide: openGuide };

  /* ---------- Affichage ---------- */
  const CAM = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const ALBUM = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15 4v16M3 12h18"/></svg>';
  const X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const fmt = v => (v == null ? tr('cote indisponible') : ownMoney(v));
  const photoInput = (label, cls = 'btn small') => `<label class="${cls}">${esc(tr(label))}<input type="file" accept="image/*" multiple class="sr" id="sc-photos"></label>`;
  const langSel = () => `<label class="field">${esc(tr('Langue des cartes'))}<select id="sc-lang">${[['', tr('Automatique')], ...LANGS.map(x => [x[0], tr(x[1])])].map(([k, n]) => `<option value="${k}" ${k === (SS.lang || '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const condSel = () => `<label class="field">${esc(tr('État de toutes les cartes'))}<select id="sc-cond">${CONDS.map(([k, n]) => `<option value="${k}" ${k === SS.cond ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const guideLink = () => `<button class="linkbtn small" data-sc="guide">${esc(tr('Comment estimer l’état ?'))}</button>`;

  function totalHtml() {
    const n = live().length;
    return `<span class="small">${esc(tr('Total de la session'))}</span><b class="num sc-sum">${ownMoney(total())}</b><span class="small">${esc(nCards(n))}</span>`;
  }
  const meta = it => `${langName(it.lang)} · ${condName(it.cond || SS.cond)}`;
  const photoN = n => 'Photo ' + n; // en français brut : la traduction se fait à l'affichage (clé « Photo {#} »)
  const phImg = th => `<span class="sc-ph">${th ? `<img src="${th}" alt="">` : ''}</span>`;
  // Les dernières photos : celles en cours de lecture, celles à vérifier, puis les cartes reconnues
  function stripHtml() {
    const rows = [];
    for (const j of [...new Set([Q[0], ...Q.slice(-2)])].filter(Boolean).sort((x, y) => y.n - x.n)) rows.push([j.n, `<div class="sc-mini">${phImg(j.th)}<span class="mid"><b>${esc(photoN(j.n))}</b><span>${esc(tr(j.run ? 'Recherche de la carte…' : 'En attente'))}</span></span><span class="sc-tag wait">${esc(tr('en cours'))}</span></div>`]);
    for (const k of SS.checks.slice(-3)) {
      const c = k.cands.length && BYKEY.get(k.cands[0]);
      rows.push([k.n, `<div class="sc-mini">${c ? `<span class="thumb">${cimg(c)}</span>` : phImg(k.th)}<span class="mid"><b>${esc(c ? cardName(c) : photoN(k.n))}</b><span>${esc(tr(c ? 'Je ne suis pas sûr de la carte' : 'Carte pas reconnue'))}</span></span><span class="sc-tag chk">${esc(tr('à vérifier'))}</span></div>`]);
    }
    for (const it of live().slice(-6)) { const c = BYKEY.get(it.key), v = valOf(it); rows.push([it.n || 1e9, `<div class="sc-mini"><span class="thumb">${cimg(c, { lang: it.lang })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))} · ${esc(meta(it))}</span></span><b class="num">${fmt(v)}</b></div>`]); }
    if (!rows.length) return `<div class="small sc-empty">${esc(tr('Les cartes reconnues s’afficheront ici.'))}</div>`;
    // les photos en cours d'abord, puis du plus récent au plus ancien
    const busy = Math.min(Q.length, 3);
    return rows.slice(0, busy).concat(rows.slice(busy).sort((x, y) => y[0] - x[0])).slice(0, 6).map(r => r[1]).join('');
  }
  // Sous la caméra : où en est la lecture des photos (ou un conseil)
  function hintHtml() {
    const n = SS.shots || 0, w = pending();
    if (n && (w || SS.checks.length || live().length)) {
      const ready = n - w;
      return `<div class="sc-state"><span><b>${esc(nPhotos(n))}</b> · ${esc(ready + ' prêtes')}</span><div class="sc-bar"><span style="width:${Math.round(100 * ready / n)}%"></span></div><span>${esc(w ? w + ' en cours' : tr('tout est lu'))}</span></div>${V.hint ? `<span>${esc(tr(V.hint))}</span>` : ''}`;
    }
    return `<span>${esc(tr(V.hint || 'Place une carte dans le cadre, puis appuie sur le bouton.'))}</span>`;
  }
  function camBody() {
    if (V.err) {
      const msg = V.err === 'refus' ? 'La caméra est bloquée pour CallIt!. Autorise-la dans les réglages du navigateur, ou scanne tes cartes avec des photos.' : 'Pas de caméra disponible ici. Tu peux scanner tes cartes avec des photos : choisis-en plusieurs d’un coup.';
      return `<div class="panel stack sc-nocam" style="gap:10px"><div>${esc(tr(msg))}</div><div class="row" style="gap:8px;flex-wrap:wrap">${photoInput('Choisir des photos', 'btn primary')}${V.err === 'refus' ? `<button class="btn small" data-sc="retry">${esc(tr('Réessayer la caméra'))}</button>` : ''}</div></div>`;
    }
    return `<div class="sc-cam"><video id="sc-video" playsinline muted autoplay></video><div class="sc-frame" aria-hidden="true"></div><div class="sc-pop" id="sc-pop" aria-live="polite"></div><div class="sc-flash" id="sc-flash" aria-live="polite"></div><div class="sc-last" id="sc-last"></div><button class="sc-shoot" data-sc="shoot" aria-label="${esc(tr('Prendre la photo'))}"></button></div>`;
  }
  function lastHtml() { return V.last && SS.shots ? `<img src="${V.last}" alt=""><i>${SS.shots}</i>` : ''; }
  // En-tête commun : flèche retour à gauche, titre juste à droite (modèle d'écran du 27/11/2026)
  const topBar = title => `<div class="top"><button class="iconbtn" data-sc="close" data-back aria-label="${esc(tr('Retour'))}">${icon('back')}</button><h1 class="title">${esc(tr(title))}</h1></div>`;
  function viewSetup() {
    const n = live().length + SS.checks.length;
    const tog = (id, on, label) => `<label class="sc-tog"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${esc(tr(label))}</b></span></label>`;
    return `<div class="sc">
      ${topBar('Scanner mon album')}
      <div class="pad stack" style="gap:12px">
        <div class="panel stack" style="gap:12px">
          <h2 class="h2" style="margin:0">${esc(tr('Réglages du scan'))}</h2>
          <div class="row sc-defs">${langSel()}${condSel()}</div>
          ${tog('sc-asklang', SS.askLang, 'Me faire vérifier la langue de chaque carte à la fin')}
          ${tog('sc-askcond', SS.askCond, 'Me faire vérifier l’état des cartes à 5 € ou plus à la fin')}
          <button class="btn small soft" data-sc="guide" style="align-self:flex-start">${esc(tr('Comment estimer l’état ?'))}</button>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary big" data-sc="start">
${esc(tr(n ? 'Continuer le scan' : 'Commencer le scan'))}</button>${n ? `<button class="btn small" data-sc="fin">${esc(F('Voir la liste ({0})', n))}</button>` : ''}</div>
      </div>
    </div>`;
  }
  const canFin = () => !!(live().length || SS.checks.length || Q.length);
  function viewCam() {
    return `<div class="sc">
      ${topBar('Scanner mon album')}
      <div class="pad"><div class="sc-total" id="sc-total">${totalHtml()}</div></div>
      <div class="pad small sc-sets"><span>${esc(SS.lang ? langName(SS.lang) : tr('Langue automatique'))} · ${esc(condName(SS.cond))} · ${esc(tr('à vérifier à la fin'))}</span><button class="linkbtn small" data-sc="setup">${esc(tr('Modifier'))}</button></div>
      <div class="pad" id="sc-cambox">${camBody()}</div>
      <div class="pad sc-hint" id="sc-hint" aria-live="polite">${hintHtml()}</div>
      <div class="pad sc-actions"><button class="btn primary" data-sc="fin" ${canFin() ? '' : 'disabled'}>${esc(tr('Terminer et vérifier'))}</button>${V.err ? '' : photoInput('Ajouter des photos')}</div>
      <div class="pad"><div class="sc-strip" id="sc-strip">${stripHtml()}</div></div>
    </div>`;
  }
  // « À vérifier » : la photo, la carte proposée, et de quoi confirmer, changer ou retirer
  function checkHtml(k) {
    const c = k.cands.length && BYKEY.get(k.cands[0]), open = V.open === k.id;
    const pair = c
      ? `<div class="sc-pair">${phImg(k.th)}<span class="arr" aria-hidden="true">→</span><a class="thumb" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c)}</a><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span><span>${esc(tr(k.cands.length > 1 ? 'Le même dessin existe dans une autre édition.' : 'Je ne suis pas sûr de la carte.'))}</span></span></div>`
      : `<div class="sc-pair">${phImg(k.th)}<span class="arr" aria-hidden="true">→</span><span class="mid"><b>${esc(tr('Carte pas reconnue'))}</b><span>${esc(tr('Photo floue ou carte penchée.'))}</span></span></div>`;
    const acts = c
      ? `<button class="btn small primary" data-sc="chkok" data-id="${esc(k.id)}">${esc(tr('C’est bien ça'))}</button><button class="btn small" data-sc="chkopen" data-id="${esc(k.id)}">${esc(tr('Changer'))}</button>`
      : `<button class="btn small primary" data-sc="chkopen" data-id="${esc(k.id)}">${esc(tr('Chercher la carte'))}</button><button class="btn small" data-sc="chknew" data-id="${esc(k.id)}">${esc(tr('Nouvelle photo'))}</button>`;
    let more = '';
    if (open) {
      const cs = k.cands.map(x => BYKEY.get(x)).filter(Boolean);
      const list = cs.map(x => `<button class="sc-cand" data-sc="chkpick" data-id="${esc(k.id)}" data-v="${esc(x.key)}"><span class="thumb">${cimg(x)}</span><span class="mid"><b>${esc(cardName(x))}</b><span>${esc(setName(x.set))}</span><span>${esc(x.set.id)} · ${esc(numLabel(x))}</span></span></button>`).join('');
      more = `${list ? `<div class="sc-cands">${list}</div>` : ''}<form class="sc-code" data-sc-form="chkcode" data-id="${esc(k.id)}"><label class="small" for="sc-code">${esc(tr('Ou tape le code du set et le numéro, imprimés en bas de la carte'))}</label><div class="row" style="gap:8px"><input id="sc-code" class="input" placeholder="${esc(tr('ex. M2a 070'))}" autocomplete="off" autocapitalize="characters"><button class="btn small primary" type="submit">OK</button></div>${V.codeErr ? `<div class="small sc-err">${esc(tr(V.codeErr))}</div>` : ''}</form>`;
    }
    return `${pair}<div class="sc-acts2">${acts}<button class="linkbtn small" data-sc="chkdel" data-id="${esc(k.id)}">${esc(tr('Retirer'))}</button></div>${more}`;
  }
  // Fin de session : les cartes rangées par valeur, et le conseil de mesurer le centrage de celles qui valent le coup
  const TIERS = [[20, 'Plus de 20 €', 'Une gradation ne vaut le coup que pour une carte chère ou très rare, en bon état et bien centrée : mesure son centrage, puis l’écran « À grader ? » compare la cote aux frais.'], [5, 'De 5 à 20 €', 'À faire grader seulement si la carte est très rare et en très bon état.'], [0, 'Moins de 5 €', ''], [-1, 'Sans cote', '']];
  function viewFin() {
    const xs = live(), n = xs.length, k = xs.filter(it => !it.off).length;
    const r = rate(userCur()) || 1;
    const tierOf = it => { const v = valOf(it); if (v == null) return -1; const e = v / r; return e >= 20 ? 20 : e >= 5 ? 5 : 0; }; // seuils en euros
    // Réglages « me faire vérifier » : la langue (si la carte existe en plusieurs) et l'état des cartes à 5 € ou plus
    const toCheckOf = (it, c) => { const l = SS.askLang && !it.langOk && c.langs.length > 1, e = SS.askCond && !it.condOk && (valOf(it) || 0) / r >= ASK_MIN; return l && e ? 'Vérifie la langue et l’état' : l ? 'Vérifie la langue' : e ? 'Vérifie l’état' : ''; };
    const row = it => {
      const c = BYKEY.get(it.key), v = valOf(it), t = tierOf(it), cond = it.cond || SS.cond, chk = toCheckOf(it, c);
      return `<div class="line sc-row${it.off ? ' off' : ''}"><input type="checkbox" class="sc-pick" data-id="${esc(it.id)}" ${it.off ? '' : 'checked'} aria-label="${esc(F('Ajouter {0}', cardName(c)))}"><a class="thumb" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c, { lang: it.lang })}</a><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span>${inCol(c) ? `<span class="small sc-owned">${esc(inCol(c) > 1 ? F('Déjà {0} dans ta collection', inCol(c)) : tr('Déjà dans ta collection'))}</span>` : ''}${chk ? `<span class="small sc-tocheck">${esc(tr(chk))}</span>` : ''}
        <span class="sc-sels"><select class="sc-ilang" data-id="${esc(it.id)}" aria-label="${esc(tr('Langue'))}">${(c.langs.length ? c.langs : [it.lang]).map(l => `<option value="${l}" ${l === it.lang ? 'selected' : ''}>${esc(langName(l))}</option>`).join('')}</select><select class="sc-icond" data-id="${esc(it.id)}" aria-label="${esc(tr('État'))}">${CONDS.map(([ck, cn]) => `<option value="${ck}" ${ck === cond ? 'selected' : ''}>${esc(cn)}</option>`).join('')}</select></span>
        ${t >= 5 ? `<a class="sc-measure ${t >= 20 ? 'hot' : ''}" href="#/centrage?carte=${encodeURIComponent(c.key)}">${icon('ruler', 14)} ${esc(tr('Mesurer le centrage'))}</a>` : ''}</span>
        <span class="px"><b class="num">${fmt(v)}</b><button class="linkbtn small" data-sc="del" data-id="${esc(it.id)}">${esc(tr('Retirer'))}</button></span></div>`;
    };
    const groups = TIERS.map(([t, label, tip]) => {
      const g = xs.filter(it => tierOf(it) === t).sort((a, b) => (valOf(b) || 0) - (valOf(a) || 0)); if (!g.length) return '';
      const sum = g.reduce((s, it) => s + (valOf(it) || 0), 0);
      return `<div class="sect between sc-tier"><b>${esc(tr(label))}</b><span class="small">${esc(nCards(g.length))}${t >= 0 ? ' · ' + ownMoney(sum) : ''}</span></div>${tip ? `<div class="pad small sc-tip">${esc(tr(tip))}</div>` : ''}<div class="list">${g.map(row).join('')}</div>`;
    }).join('');
    const ks = SS.checks, shown = V.allChk ? ks : ks.slice(0, 2);
    const checks = ks.length ? `<div class="sect between sc-tier"><b>${esc(tr('À vérifier'))}</b><span class="small">${esc(ks.length + ' photos sur ' + Math.max(SS.shots || 0, ks.length))}</span></div>
      <div class="pad"><div class="sc-chk">${shown.map(checkHtml).join('<div class="sc-sep"></div>')}${ks.length > shown.length ? `<div class="sc-sep"></div><button class="linkbtn small" data-sc="chkall" style="align-self:flex-start">${esc('Voir les ' + (ks.length - shown.length) + ' autres')}</button>` : ''}</div></div>` : '';
    const busy = Q.length ? `<div class="pad small sc-busy">${esc('Encore ' + nPhotos(Q.length) + ' en cours de lecture…')}</div>` : '';
    const empty = !n && !ks.length && !Q.length;
    return `<div class="sc">
      <div class="top"><button class="iconbtn" data-sc="back" data-back aria-label="${esc(tr('Reprendre le scan'))}">${icon('back')}</button><h1 class="title">${esc(tr('Fin de la session'))}</h1></div>
      <div class="pad"><div class="sc-total">${totalHtml()}</div></div>${busy}
      ${empty ? `<div class="pad"><div class="panel">${esc(tr('La session est vide.'))} <button class="linkbtn" data-sc="back">${esc(tr('Reprendre le scan'))}</button></div></div>` : `${checks}
      ${n ? `<div class="pad sc-actions">${n > 1 ? `<button class="linkbtn small" data-sc="pickall">${esc(tr(k === n ? 'Tout décocher' : 'Tout cocher'))}</button>` : ''}${guideLink()}</div>${groups}` : ''}
      <div class="pad sc-actions"><button class="btn primary" data-sc="addall" ${k ? '' : 'disabled'}>${esc(k === n ? (n > 1 ? F('Ajouter les {0} cartes à ma collection', n) : tr('Ajouter la carte à ma collection')) : k > 1 ? F('Ajouter les {0} cartes cochées', k) : F('Ajouter la carte cochée'))}</button><button class="btn small" data-sc="back">${esc(tr('Reprendre le scan'))}</button><button class="linkbtn small" data-sc="clear">${esc(tr('Vider la session'))}</button></div>
      ${n ? `<p class="pad small sc-note">${esc(tr('Les cotes sont celles du guide de prix Cardmarket, ajustées selon l’état et la langue. Tu pourras modifier chaque carte dans ta collection.'))}</p>` : ''}`}
    </div>`;
  }
  const nPhotos = n => (n > 1 ? n + ' photos' : n + ' photo');

  function mount() {
    root = document.createElement('div');
    app.innerHTML = ''; app.appendChild(root);
    draw();
  }
  function draw() {
    if (!root || !app.contains(root)) return;
    root.innerHTML = V.view === 'fin' ? viewFin() : V.view === 'setup' ? viewSetup() : viewCam();
    if (V.view === 'cam') {
      const vid = root.querySelector('#sc-video');
      if (vid && V.stream) { vid.srcObject = V.stream; vid.play().catch(() => {}); }
      if (!V.stream && !V.err) startCam();
      drawCam();
    }
  }
  // Mise à jour sans refaire la vidéo (sinon l'image se coupe à chaque carte)
  function drawCam() {
    if (!root || V.view !== 'cam') return;
    const box = root.querySelector('#sc-cambox');
    if (box && !!V.err !== !!box.querySelector('.sc-nocam')) { draw(); return; }
    const set = (id, h) => { const el = root.querySelector(id); if (el) el.innerHTML = h; };
    set('#sc-total', totalHtml()); set('#sc-strip', stripHtml()); set('#sc-last', lastHtml()); drawHint();
    const fin = root.querySelector('[data-sc="fin"]'); if (fin) fin.disabled = !canFin();
    const sh = root.querySelector('.sc-shoot'); if (sh) sh.disabled = !V.stream;
    const fl = root.querySelector('#sc-flash');
    if (fl && V.flash && Date.now() - V.flash < 300) { fl.textContent = tr('Photo ' + SS.shots + ' gardée'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); V.flash = 0; }
    const pop = root.querySelector('#sc-pop');
    if (pop && V.pop && Date.now() - V.popT < 1500) {
      pop.innerHTML = `<b class="num">${V.pop.v == null ? esc(tr('cote indisponible')) : '+' + ownMoney(V.pop.v)}</b><span>${esc(V.pop.name)}</span>`;
      pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
      const t = root.querySelector('.sc-sum'); if (t) { t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
      V.pop = null;
    }
  }
  function drawHint() { const el = root && root.querySelector('#sc-hint'); if (el) el.innerHTML = hintHtml(); }

  /* ---------- Actions ---------- */
  // Ajoute les cartes cochées ; celles qu'on a décochées restent dans la session (on peut la vider ensuite)
  function addAll() {
    const xs = live().filter(it => !it.off); if (!xs.length) return;
    const today = new Date().toISOString().slice(0, 10);
    for (const it of xs) collection.push({ id: newId(), key: it.key, lang: it.lang, cond: it.cond || SS.cond, rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: today, note: '' });
    saveCol(); recordHistory();
    const n = xs.length, done = new Set(xs.map(it => it.id)); SS.items = SS.items.filter(it => !done.has(it.id)); if (!SS.items.length && !SS.checks.length && !Q.length) { SS.shots = 0; V.last = ''; } saveS(); V.view = 'setup'; V.hint = '';
    stopCam(); location.hash = '#/collection';
    setTimeout(() => toast(n > 1 ? tr(n + ' cartes ajoutées à ta collection') : tr('Carte ajoutée à ta collection')), 50);
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-sc]'); if (!el) return;
    const a = el.dataset.sc;
    if (a === 'guide') { e.preventDefault(); openGuide(); return; }
    if (a === 'gsel') { GSEL = el.dataset.v; const box = el.closest('.sc-guidebox'); if (box) { box.innerHTML = guideHtml(); const on = box.querySelector('.sc-gtab.on'); } return; }
    if (!isScan()) return;
    const chk = el.dataset.id && SS.checks.find(x => x.id === el.dataset.id);
    const dropChk = id => { SS.checks = SS.checks.filter(x => x.id !== id); if (V.open === id) V.open = null; V.codeErr = ''; };
    if (a === 'close') { stopCam(); V.view = 'setup'; history.length > 1 ? history.back() : (location.hash = '#/'); }
    else if (a === 'start') { V.view = 'cam'; V.hint = ''; draw(); }
    else if (a === 'shoot') shoot();
    else if (a === 'setup') { stopCam(); V.view = 'setup'; draw(); }
    else if (a === 'fin') { stopCam(); V.view = 'fin'; V.hint = ''; draw(); window.scrollTo(0, 0); }
    else if (a === 'back') { V.view = 'cam'; draw(); }
    else if (a === 'chkok' && chk) { const c = BYKEY.get(chk.cands[0]); if (c) add(c, langFor(c, { langs: [] }, chk.text), chk.n); dropChk(chk.id); saveS(); draw(); }
    else if (a === 'chkopen' && chk) { V.open = V.open === chk.id ? null : chk.id; V.codeErr = ''; draw(); }
    else if (a === 'chkpick' && chk) { const c = BYKEY.get(el.dataset.v); if (c) add(c, langFor(c, { langs: [] }, chk.text), chk.n); dropChk(chk.id); saveS(); draw(); }
    else if (a === 'chkdel' && chk) { dropChk(chk.id); saveS(); draw(); }
    else if (a === 'chknew' && chk) { dropChk(chk.id); saveS(); V.view = 'cam'; draw(); }
    else if (a === 'chkall') { V.allChk = true; draw(); }
    else if (a === 'retry') { V.err = ''; draw(); }
    else if (a === 'del') { SS.items = SS.items.filter(it => it.id !== el.dataset.id); saveS(); draw(); }
    else if (a === 'clear') { SS.items = []; SS.checks = []; SS.shots = Q.length; V.last = ''; saveS(); V.view = 'setup'; draw(); }
    else if (a === 'addall') addAll();
    else if (a === 'pickall') { const xs = live(), on = xs.every(it => !it.off); xs.forEach(it => { it.off = on; }); saveS(); draw(); }
  });
  // Code du set et numéro tapés (« M2a 070 », « sv2a-25 », « base1 4/102 ») : la carte de ce set à ce numéro
  function byCode(q) {
    const t = String(q || '').trim().toLowerCase().replace(/\s*\/\s*\d+/g, '').replace(/[\s_-]+/g, ' ').trim();
    const parts = t.split(' ').filter(Boolean);
    const tries = [];
    if (parts.length >= 2) { tries.push([parts.slice(0, -1).join(''), parts[parts.length - 1]]); tries.push([parts.slice(1).join(''), parts[0]]); }
    const norm0 = n => n.replace(/^0+(?=\w)/, '');
    for (const [code, num] of tries) {
      const hits = CARDS.filter(c => !c.x && c.set.id.toLowerCase().replace(/[\s_-]+/g, '') === code && norm0(String(c.num).toLowerCase()) === norm0(num));
      if (hits.length) return hits[0];
    }
    return null;
  }
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-sc-form="chkcode"]'); if (!f || !isScan()) return;
    e.preventDefault();
    const chk = SS.checks.find(x => x.id === f.dataset.id); if (!chk) return;
    const q = (f.querySelector('#sc-code') || {}).value || '', c = byCode(q);
    if (!c) {
      V.codeErr = 'Carte introuvable : vérifie le code (ex. M2a) et le numéro (ex. 070).';
      draw(); const i = root && root.querySelector('#sc-code'); if (i) { i.value = q; i.focus(); } return;
    }
    add(c, langFor(c, { langs: [] }, chk.text), chk.n);
    SS.checks = SS.checks.filter(x => x.id !== chk.id); V.open = null; V.codeErr = ''; saveS(); draw();
  });
  document.addEventListener('change', e => {
    if (!isScan()) return;
    const t = e.target, it = t.dataset && t.dataset.id && SS.items.find(x => x.id === t.dataset.id);
    if (t.id === 'sc-photos' && t.files && t.files.length) { const fs = [...t.files]; t.value = ''; fromPhotos(fs); }
    else if (t.id === 'sc-lang') { SS.lang = t.value; saveS(); }
    else if (t.id === 'sc-cond') { SS.cond = t.value; saveS(); }
    else if (t.id === 'sc-asklang') { SS.askLang = t.checked; saveS(); }
    else if (t.id === 'sc-askcond') { SS.askCond = t.checked; saveS(); }
    else if (it && t.classList.contains('sc-pick')) { it.off = !t.checked; saveS(); draw(); }
    else if (it && t.classList.contains('sc-ilang')) { it.lang = t.value; it.langOk = true; saveS(); draw(); }
    else if (it && t.classList.contains('sc-icond')) { it.cond = t.value; it.condOk = true; saveS(); draw(); }
  });
  // Téléphone en veille ou autre onglet : on coupe la caméra, et on la rallume au retour
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopCam();
    else if (isScan() && V.view === 'cam' && root && app.contains(root)) startCam();
  });

  /* ---------- Le bouton de scan ---------- */
  // Depuis le 30/11/2026 (Jérémie) : « Scanner » ouvre le choix « Une carte / Un album » (voyage.js) ; « Une carte » mène à
  // « Scanner une carte » (#/scanner : recto, verso, détails), qui mesure le centrage et analyse l'état.
  const versScanner = () => { if (window.CallItScanner) CallItScanner.neuf(''); if (location.hash.startsWith('#/scanner')) render(); else location.hash = '#/scanner'; };
  const choix = () => { if (window.CallItScanSheet) CallItScanSheet(); else versScanner(); };
  window.CallItScanChoice = () => { if (PKM) choix(); else { const i = document.getElementById('scanfile'); if (i) i.click(); } };
  // Le bouton appareil photo de l'accueil ouvre le même choix
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('label.iconbtn[for="scanfile"]');
    if (!l || !PKM || e.target.closest('dialog')) return;
    e.preventDefault(); choix();
  }, true);

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    const r = route();
    if (DB && S.face && r === 'etats') { document.body.dataset.face = G() ? 'galerie' : 'marche'; document.title = tr('Comment estimer l’état d’une carte') + ' · CallIt!'; if (root) { stopCam(); root = null; } app.innerHTML = viewEtats() + tabs(''); return; }
    if (DB && S.face && isScan()) {
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      document.title = tr('Scanner mon album') + ' · CallIt!';
      if (!PKM) { location.hash = '#/'; return; }
      if (root && app.contains(root)) { if (V.view === 'cam') drawCam(); else draw(); return; }
      if (V.view === 'cam') V.view = 'setup'; // en revenant sur l'écran : d'abord les réglages (la liste « fin » reste ouverte)
      mount();
      return;
    }
    if (root) { stopCam(); root = null; }
    baseRender(keepFocus);
  };
  if (DB && S.face && (isScan() || route() === 'etats')) render();
})();
