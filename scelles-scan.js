/* CallIt! · Scanner un scellé (#/scanner-scelle, 08/12/2026, fil « Scanner les produits scellés »).
   On vise la face avant d'une boîte (ETB, coffret, display, blister, booster) ou son code-barres, et l'appli retrouve le produit
   de data/sealed.json : cote Cardmarket, langue de la boîte, Ajouter à ma collection, fiche. Gratuit, sans IA, rien n'est envoyé :
   - face avant : points remarquables comparés au catalogue data/scelles-traits.bin (scelles-traits.js, 1 811 faces, 1 895 produits) ;
   - code-barres : lu par le navigateur quand il sait le faire (BarcodeDetector : Chrome Android, pas l'iPhone), comparé aux UPC
     américains donnés par TCGplayer (data/scelles-traits.json). Les éditions européennes ont d'autres codes : la face avant compte d'abord.
   Une boîte du même dessin existe en plusieurs langues : la personne choisit la langue de la sienne.
   Fichier séparé de app.js : il réutilise ses fonctions (SEALED, loadSealed, sPrice, eur, sealedLangs, openSealedSheet, scanReleve…). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof loadSealed !== 'function') return;

  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const ici = () => route() === 'scanner-scelle';
  const V = { vue: 'cam', stream: null, err: '', occupe: false, res: null, photo: '', choix: 0, lang: '' };
  let root = null, CAT = null, catCharge = null, codes = null;

  /* ---------- Catalogue (3,4 Mo, chargé à la première ouverture de l'écran puis gardé par le navigateur) ---------- */
  function script(src) {
    return new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  }
  function chargerCatalogue() {
    if (CAT || catCharge) return catCharge;
    setTimeout(() => lecteurPret(), 1500); // lecteur de texte pour la langue de la boîte, préparé pendant que l'on vise
    catCharge = Promise.all([
      script('vendor/jsfeat/jsfeat.min.js').then(() => script('scelles-traits.js')),
      fetch('data/scelles-traits.bin').then(r => { if (!r.ok) throw new Error('bin'); return r.arrayBuffer(); }),
      fetch('data/scelles-traits.json').then(r => r.json()),
      SEALED ? null : loadSealed()
    ]).then(([, buf, j]) => {
      const t = new Uint32Array(buf, 0, 2), n = t[0], N = t[1];
      const debut = new Uint32Array(buf, 8, n + 1), w = new Uint32Array(buf, 8 + 4 * (n + 1), N * 8);
      CAT = { n, debut, w, img: j.img, cm: j.cm };
      codes = j.codes || {};
    }).catch(e => { catCharge = null; throw e; });
    return catCharge;
  }

  /* ---------- Caméra ---------- */
  async function demarrerCam() {
    if (V.stream || V.vue !== 'cam') return;
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { V.err = 'nocam'; dessiner(); return; }
    try {
      V.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { V.err = e && e.name === 'NotAllowedError' ? 'refus' : 'nocam'; dessiner(); return; }
    if (!ici() || V.vue !== 'cam') { couperCam(); return; }
    V.err = '';
    const vid = root && root.querySelector('#ss-video');
    if (vid) { vid.srcObject = V.stream; vid.play().catch(() => {}); }
    const bt = root && root.querySelector('[data-ss="declic"]'); if (bt) bt.disabled = false;
  }
  function couperCam() { if (V.stream) { V.stream.getTracks().forEach(t => t.stop()); V.stream = null; } }

  // Image du cadre (avec un peu de marge : la boîte n'y est jamais pile), et la vue entière pour le code-barres
  function prendre() {
    const vid = root && root.querySelector('#ss-video'), fr = root && root.querySelector('.ss-cadre');
    if (!vid || !fr || !vid.videoWidth) return null;
    const vb = vid.getBoundingClientRect(), fb = fr.getBoundingClientRect();
    const s = Math.max(vb.width / vid.videoWidth, vb.height / vid.videoHeight);
    const ox = (vb.width - vid.videoWidth * s) / 2, oy = (vb.height - vid.videoHeight * s) / 2, m = 0.06 * fb.width;
    let sx = (fb.left - vb.left - m - ox) / s, sy = (fb.top - vb.top - m - oy) / s, sw = (fb.width + 2 * m) / s, sh = (fb.height + 2 * m) / s;
    sx = Math.max(0, sx); sy = Math.max(0, sy); sw = Math.min(vid.videoWidth - sx, sw); sh = Math.min(vid.videoHeight - sy, sh);
    const cv = document.createElement('canvas'); cv.width = Math.round(sw); cv.height = Math.round(sh);
    cv.getContext('2d').drawImage(vid, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    const tout = document.createElement('canvas'); tout.width = vid.videoWidth; tout.height = vid.videoHeight;
    tout.getContext('2d').drawImage(vid, 0, 0);
    return { cadre: cv, tout };
  }

  // Niveaux de gris à H px de haut (le catalogue est à 240 px)
  function gris(src, H) {
    H = Math.round(H || 400); const W = Math.max(64, Math.round(src.width * H / src.height)), cv = document.createElement('canvas');
    cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.drawImage(src, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
    return { g: out, W, H };
  }

  /* ---------- Reconnaissance ---------- */
  // Paires de points qui suivent la même mise en place (2e étape). Photo réelle du 08/12 : bonne boîte 111, autre dessin ≤ 21.
  const VERIF = { min: 15, sur: 30, ecart: 2.5 };
  async function codeBarres(img) {
    if (!('BarcodeDetector' in window) || !codes) return null;
    try {
      const det = new BarcodeDetector({ formats: ['ean_13', 'upc_a', 'upc_e'] });
      for (const b of await det.detect(img)) {
        const v = String(b.rawValue || '').replace(/\D/g, ''), k = v.length === 13 && v[0] === '0' ? v.slice(1) : v;
        if (codes[k]) return { code: k, cm: codes[k] };
      }
    } catch (e) { /* lecteur absent ou refusé : on passe à la face avant */ }
    return null;
  }
  const LOT = /\bcase\b/i, VIDE = /\bempty\b/i; // « 10 Elite Trainer Box Case » : le carton de 10, montré après la boîte seule
  // Produits d'une face, le plus courant d'abord (pas d'édition d'Asie, pas de lot de 10)
  function produitsDe(i) {
    return (CAT.cm[i] || []).map(id => SEALED.byId.get(id)).filter(x => x && !VIDE.test(x.name))
      .sort((a, b) => (!!a.asia - !!b.asia) || (LOT.test(a.name) - LOT.test(b.name)) || (!!sPrice(b) - !!sPrice(a)));
  }
  async function reconnaitre(images) {
    await chargerCatalogue();
    const T = window.CallItScellesTraits;
    const code = images.tout ? await codeBarres(images.tout) : null;
    if (code) {
      const xs = code.cm.map(id => SEALED.byId.get(id)).filter(Boolean);
      if (xs.length) return { via: 'code', sur: xs.length === 1, liste: xs };
    }
    // 1re étape : les points de la photo votent dans tout le catalogue (rapide, mais peu sûr) → une trentaine de boîtes candidates.
    // La boîte n'a pas la même taille selon la photo : on lit le cadre et la photo entière à plusieurs tailles.
    const votes = new Map();
    // Boîte tenue de près (elle remplit le cadre) : c'est en petit qu'elle se retrouve le mieux (essai caméra de Jérémie, 08/12)
    const passes = [[images.cadre, 200], [images.cadre, 240], [images.cadre, 300], [images.tout, 300], [images.tout, 600], [images.tout, 800]].filter(x => x[0]);
    for (const [src, h] of passes) {
      const p = gris(src, Math.min(h, src.height * 1.5)), q = T.traits(p.g, p.W, p.H, 300);
      for (const r of T.comparer(CAT, q, 12)) votes.set(r.i, Math.max(votes.get(r.i) || 0, r.v));
    }
    const cands = [...votes].sort((a, b) => b[1] - a[1]).slice(0, 20).map(x => x[0]);
    if (!cands.length) return { via: 'face', sur: false, liste: [] };
    // 2e étape : vérification fine du dessin, boîte par boîte (voir ajuster() dans scelles-traits.js)
    const vues = [];
    for (const src of [images.tout, images.cadre].filter(Boolean)) {
      const p = gris(src, Math.min(src === images.cadre ? 400 : 800, src.height)); vues.push({ p, q: T.traits(p.g, p.W, p.H, 800), src });
    }
    const notes = [];
    for (const i of cands) {
      const f = await faceGrise(CAT.img[i]); if (!f) continue;
      const ff = T.traits(f.g, f.W, f.H, 500);
      let best = { n: 0 };
      for (const v of vues) { const r = T.ajuster(T.apparier(ff, v.q, f.W, f.H, v.p.W, v.p.H), Math.max(6, f.H / 50), 400); if (r.n > best.n) best = { ...r, v, f }; }
      notes.push({ i, n: best.n, best });
    }
    notes.sort((a, b) => b.n - a.n);
    const n1 = notes.length ? notes[0].n : 0;
    if (n1 < VERIF.min) return { via: 'face', sur: false, liste: [] };
    // Même dessin (ETB, ETB Pokémon Center, carton de 10…) : presque autant de paires que la 1re → proposées ensemble
    const famille = notes.filter(x => x.n >= 0.6 * n1), autres = notes.filter(x => x.n < 0.6 * n1);
    const sur = n1 >= VERIF.sur && (!autres.length || autres[0].n * VERIF.ecart <= n1);
    const fam = []; famille.forEach(x => produitsDe(x.i).forEach(y => { if (!fam.includes(y)) fam.push(y); }));
    fam.sort((a, b) => (LOT.test(a.name) - LOT.test(b.name)) || (!!a.asia - !!b.asia)); // la boîte seule avant le carton de 10
    // Plusieurs produits au même dessin (boîte et tin, Build & Battle et son présentoir) : on demande « C'est celui-ci ? »
    const sur2 = sur && fam.filter(x => !LOT.test(x.name)).length <= 1;
    const liste = fam; autres.slice(0, 4).forEach(x => produitsDe(x.i).forEach(y => { if (!liste.includes(y)) liste.push(y); }));
    return { via: 'face', sur: sur2, liste: liste.slice(0, 8), points: n1, cadre: notes[0].best };
  }
  // Face du catalogue en gris, 320 px de haut, sans le côté des boîtes vues de 3/4 (même découpe que outils/scelles_traits.py)
  const visages = new Map();
  async function boitesIndex() {
    if (!window.CallItBoites) window.CallItBoites = await fetch(surSite('salle3d/boites/index.json')).then(r => r.json());
    if (!boitesIndex.ra) { boitesIndex.ra = {}; for (const v of Object.values(CallItBoites.p)) boitesIndex.ra[v[0]] = v[3] === 'b' ? v[1] : 0; }
    return boitesIndex.ra;
  }
  async function faceGrise(nom) {
    if (visages.has(nom)) return visages.get(nom);
    let res = null;
    try {
      const ra = (await boitesIndex())[nom], im = new Image(); im.crossOrigin = 'anonymous'; im.src = surSite('salle3d/boites/' + nom + '.webp'); await im.decode();
      const sw = ra && im.naturalWidth > Math.round(im.naturalHeight * ra) + 2 ? Math.round(im.naturalHeight * ra) : im.naturalWidth;
      const H = 320, W = Math.max(64, Math.round(sw * H / im.naturalHeight)), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, sw, im.naturalHeight, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
      for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
      res = { g: out, W, H };
    } catch (e) { /* image absente : la boîte est ignorée */ }
    visages.set(nom, res); return res;
  }

  async function lancer(images, apercu) {
    if (V.occupe) return;
    V.occupe = true; V.photo = apercu || ''; dessiner();
    const t0 = performance.now();
    try {
      const r = await reconnaitre(images);
      V.res = r; V.choix = 0; V.lang = ''; V.toutesLangs = false; V.langLue = false; V.langChoisie = false;
      V.vue = r.liste.length ? 'res' : 'rien';
      scanReleve(r.liste.length ? (r.sur ? 'sure' : 'propose') : 'rien', r.liste.slice(0, 3).map(x => 'scelle:' + x.id), r.via === 'code' ? 'code' : 'scelle');
      V.duree = Math.round(performance.now() - t0);
      if (r.via === 'face' && r.cadre && r.cadre.A) lireLangue(r.cadre).then(l => {
        if (!l || V.res !== r || V.langChoisie) return;
        V.lang = l; V.langLue = true; if (V.vue === 'res') dessiner();
      });
    } catch (e) { V.vue = 'cam'; V.err = 'charge'; }
    V.occupe = false;
    if (V.vue !== 'cam') couperCam();
    dessiner();
  }
  /* ---------- Langue de la boîte : les mots imprimés dessus (les boîtes FR/IT/DE ont le même dessin que l'anglaise) ----------
     La boîte trouvée est découpée dans la photo grâce à la mise en place de la vérification, puis lue (lecteur de texte de l'appli,
     alphabet latin). Lu après l'affichage du résultat : rien à attendre. */
  const MOTS = {
    it: /ALLENATORE|FUORICLASSE|GIOCO|COLLEZIONABIL|BUSTE|ESPANSIONE|ATTENZIONE/,
    fr: /DRESSEUR|COFFRET|COLLECTIONNER|JEU DE CARTES|ATTENTION|EXTENSION/,
    de: /SAMMELKARTEN|TOP.?TRAINER|ACHTUNG|ERWEITERUNG|KARTENSPIEL/,
    es: /ENTRENADOR|COLECCIONABLE|JUEGO DE CARTAS|ADVERTENCIA|EXPANSI[OÓ]N/,
    pt: /TREINADOR|COLECION[AÁ]VE|JOGO DE CARTAS|ATEN[CÇ][AÃ]O/,
    en: /TRADING CARD|ELITE TRAINER|WARNING|CHOKING|BOOSTER PACKS/
  };
  // Le lecteur de texte (≈ 5 Mo la 1re fois) est préparé dès l'ouverture de l'écran : sur téléphone, le charger après la photo
  // prenait plus que le temps laissé et la langue n'était jamais lue (essai de Jérémie, 08/12)
  let lecteurP = null;
  const lecteurPret = () => lecteurP || (typeof getOcr === 'function' ? (lecteurP = getOcr().catch(e => { lecteurP = null; return null; })) : Promise.resolve(null));
  async function lireLangue(c) {
    try {
      // photo → face : x' = a x + b y + c ; on inverse pour placer les coins de la face dans la photo
      const [a, b, cc, d, e, f] = c.A, det = a * e - b * d; if (!det) return null;
      const inv = (X, Y) => [(e * (X - cc) - b * (Y - f)) / det, (-d * (X - cc) + a * (Y - f)) / det];
      const w = await Promise.race([lecteurPret(), new Promise(ok => setTimeout(() => ok(null), 30000))]); if (!w) return null;
      // Bandes de texte de la face : le haut (« Elite Trainer Box », « Set Allenatore Fuoriclasse »…) et le bas (avertissement)
      let txt = '';
      for (const [ya, yb] of [[0, 0.16], [0.88, 1]]) {
        const pts = [[0, ya * c.f.H], [c.f.W, ya * c.f.H], [c.f.W, yb * c.f.H], [0, yb * c.f.H]].map(([X, Y]) => inv(X, Y));
        const k = c.v.src.width / c.v.p.W, xs = pts.map(p => p[0] * k), ys = pts.map(p => p[1] * k);
        const x0 = Math.max(0, Math.min(...xs)), y0 = Math.max(0, Math.min(...ys)), x1 = Math.min(c.v.src.width, Math.max(...xs)), y1 = Math.min(c.v.src.height, Math.max(...ys));
        if (x1 - x0 < 40 || y1 - y0 < 8) continue;
        const z = Math.min(4, 1600 / (x1 - x0)), cv = document.createElement('canvas'); cv.width = Math.round((x1 - x0) * z); cv.height = Math.round((y1 - y0) * z);
        cv.getContext('2d').drawImage(c.v.src, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height);
        const lu = await Promise.race([w.recognize(cv), new Promise(ok => setTimeout(() => ok(null), 12000))]);
        txt += ' ' + String(lu && lu.data && lu.data.text || '');
      }
      txt = txt.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
      const t2 = txt.normalize('NFC'); let best = null, n = 0;
      for (const [l, re] of Object.entries(MOTS)) { const m = (t2.match(new RegExp(re.source, 'g')) || []).length; if (m > n) { n = m; best = l; } }
      return best;
    } catch (e) { return null; }
  }
  function depuisFichier(f) {
    if (!f) return;
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      lancer({ cadre: null, tout: cv }, cv.toDataURL('image/jpeg', 0.7));
      URL.revokeObjectURL(url);
    };
    im.src = url;
  }

  /* ---------- Écrans ---------- */
  const BOITE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5l9-4 9 4v8.5l-9 4-9-4z"/><path d="M3 9.5l9 4 9-4M12 13.5V22"/><path d="M7.5 7.5l9 4" stroke-width="2.2"/><path d="M5 2.5l1 1.6M12 1.5v2M19 2.5l-1 1.6" stroke-linecap="round"/></svg>';
  // Boîte vue de 3/4 : on ne montre que la face avant (le côté est collé à droite dans l'image)
  const faceRa = x => { const p = (window.CallItBoites && CallItBoites.p) || null, v = p && p[x.id]; return v && boiteFace(v) ? v[1] : 0; };
  const faceDe = x => { const p = (window.CallItBoites && CallItBoites.p) || null; const v = p && p[x.id]; return v ? surSite('salle3d/boites/' + v[0] + '.webp') : ''; };
  const langsVues = x => { const l = sealedLangs(x), pref = [S.nameLang, 'fr', 'en', 'it', 'de'].filter((v, i, a) => v && a.indexOf(v) === i && l.includes(v)); return x.asia ? l.slice(0, 4) : pref.slice(0, 4); };

  function vueCam() {
    const msg = V.err === 'refus' ? tr('L’appareil photo est bloqué pour CallIt!. Autorise-le dans les réglages du navigateur, ou choisis une photo.')
      : V.err === 'nocam' ? tr('Pas d’appareil photo ici : choisis une photo de la boîte.')
      : V.err === 'charge' ? tr('Le catalogue des boîtes ne s’est pas chargé. Vérifie ta connexion et réessaie.') : '';
    return `<div class="ss-cam">
      <video id="ss-video" playsinline muted autoplay></video>
      <div class="top ss-top">${backBtn()}<h1 class="title">${tr('Scanner un scellé')}</h1></div>
      ${msg ? `<div class="ss-pill ss-err">${esc(msg)}</div>` : ''}
      <div class="ss-cadre"><i></i><i></i><i></i><i></i></div>
      ${V.occupe ? `<div class="ss-pill"><span class="ss-dot"></span>${tr('Je cherche ta boîte…')}</div>` : ''}
      <div class="ss-pied">
        <button class="ss-declic" data-ss="declic" aria-label="${esc(tr('Prendre la photo'))}"${V.stream ? '' : ' disabled'}></button>
        <span class="ss-aide">${tr('Vise la face avant')}<br>${tr('ou le code-barres.')}</span>
        <label class="btn small ss-choisir">${tr('Choisir')}<input type="file" accept="image/*" data-ss="fichier" hidden></label>
      </div></div>`;
  }

  function vueRes() {
    const r = V.res, x = r.liste[V.choix], p = sPrice(x), langs = langsVues(x);
    const lang = V.lang && langs.includes(V.lang) ? V.lang : langs[0];
    // 3 langues et « … » pour les autres (maquette validée du 06/12), la langue choisie toujours visible
    let vues = V.toutesLangs ? langs : langs.slice(0, 3); if (!vues.includes(lang)) vues = [...vues.slice(0, 2), lang];
    const titre = r.sur || V.choix ? tr('Produit reconnu') : tr('C’est celui-ci ?');
    const via = r.via === 'code' ? tr('reconnu par son code-barres') : V.langLue && V.lang === lang ? tr('langue lue sur la boîte') : tr('reconnu par sa face avant');
    const face = faceDe(x), autres = r.liste.filter((y, i) => i !== V.choix).slice(0, 4);
    const tire = window.CallItSorties && CallItSorties.boosters && CallItSorties.boosters(x);
    return `<div class="top">${backBtn()}<h1 class="title">${titre}</h1></div>
    <div class="pad"><div class="panel ss-res">
      <div class="ss-pics">${V.photo ? `<img class="ss-mine" src="${V.photo}" alt="${esc(tr('Ta photo'))}">` : ''}${face ? `<img class="ss-face" src="${face}" alt=""${faceRa(x) ? ` style="aspect-ratio:${faceRa(x)};width:${Math.round(160 * faceRa(x))}px;height:auto;flex:0 1 auto;object-fit:cover;object-position:left"` : ''}>` : `<span class="ss-face ss-noface">${sealPic(x, 56)}</span>`}</div>
      <h2 class="ss-nom">${esc(typeof sealNom === 'function' ? sealNom(x) : x.name)}</h2>
      <div class="sub">${esc(x.catFr)}${x.added && x.added > '2008' ? ' · ' + x.added.slice(0, 4) : ''} · ${esc(via)}</div>
      <div class="ss-prix"><b class="num">${p ? eur(p) : '—'}</b><span class="sub">${x.low ? esc(F('dès {0}', eur(x.low))) + ' · ' : ''}Cardmarket</span></div>
      <div class="ss-langs"><span class="sub">${tr('Ta boîte :')}</span>${vues.map(l => `<button class="chip${l === lang ? ' on' : ''}" data-ss="lang" data-v="${l}">${esc(tr(LANG[l].name))}</button>`).join('')}${vues.length < langs.length ? `<button class="chip" data-ss="langs" aria-label="${esc(tr('Autres langues'))}">…</button>` : ''}</div>
      <div class="row"><button class="btn primary" data-act="sadd" data-id="${x.id}" data-lang="${lang}">+ ${tr('Ajouter à ma collection')}</button></div>
      <div class="row ss-liens"><a class="btn small" href="#/scelle/${x.id}">${tr('Voir la fiche')}</a>${tire ? `<a class="btn small" href="#/scelle/${x.id}">${tr('Ce qu’on tire en moyenne')}</a>` : ''}<button class="btn small" data-ss="encore">${icon('camera', 16)} ${tr('Scanner une autre')}</button></div>
      ${autres.length ? `<div class="ss-alt"><b>${tr('Ce n’est pas lui ?')}</b><div class="ss-alts">${autres.map(y => { const f = faceDe(y); return `<button data-ss="autre" data-v="${r.liste.indexOf(y)}">${f ? `<img src="${f}" alt="" loading="lazy">` : sealPic(y, 30)}<span>${esc(y.catFr)}</span><span class="ss-alt-nom">${esc(y.name)}</span></button>`; }).join('')}</div></div>` : ''}
    </div></div>${tabs('')}`;
  }

  function vueRien() {
    return `<div class="top">${backBtn()}<h1 class="title">${tr('Scanner un scellé')}</h1></div>
    <div class="pad"><div class="panel stack">${V.photo ? `<img class="ss-mine ss-mine-seule" src="${V.photo}" alt="">` : ''}
      <b>${tr('Je ne trouve pas cette boîte.')}</b>
      <div class="sub">${tr('Prends la face avant de près, bien à plat et sans reflet, ou cherche le produit par son nom.')}</div>
      <div class="row"><button class="btn primary" data-ss="encore">${icon('camera', 16)} ${tr('Reprendre la photo')}</button><a class="btn" href="#/recherche?t=scelles">${tr('Chercher par le nom')}</a></div>
    </div></div>${tabs('')}`;
  }

  function dessiner() {
    if (!root) return;
    if (V.vue === 'cam') {
      const vidAvant = root.querySelector('#ss-video');
      root.innerHTML = vueCam();
      const vid = root.querySelector('#ss-video');
      if (V.stream && vid) { vid.srcObject = V.stream; vid.play().catch(() => {}); }
      else if (!vidAvant || !V.err) demarrerCam();
      document.body.classList.add('ss-plein');
    } else {
      document.body.classList.remove('ss-plein');
      root.innerHTML = V.vue === 'res' ? vueRes() : vueRien();
    }
    if (typeof i18nApply === 'function') i18nApply(root);
  }
  function monter() {
    app.innerHTML = '<div id="ss-root"></div>';
    root = app.querySelector('#ss-root');
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-ss]'); if (!b) return;
      const a = b.dataset.ss;
      if (a === 'declic') { const im = prendre(); if (im) lancer(im, im.cadre.toDataURL('image/jpeg', 0.7)); }
      else if (a === 'lang') { V.lang = b.dataset.v; V.langChoisie = true; V.langLue = false; dessiner(); }
      else if (a === 'langs') { V.toutesLangs = true; dessiner(); }
      else if (a === 'autre') { V.choix = +b.dataset.v; V.lang = ''; V.toutesLangs = false; scanReleve('choisie', ['scelle:' + V.res.liste[V.choix].id], 'scelle'); dessiner(); window.scrollTo(0, 0); }
      else if (a === 'encore') { V.vue = 'cam'; V.res = null; V.err = ''; dessiner(); }
    });
    root.addEventListener('change', e => { const i = e.target.closest('input[data-ss="fichier"]'); if (i && i.files[0]) depuisFichier(i.files[0]); i && (i.value = ''); });
    chargerCatalogue().catch(() => { V.err = 'charge'; dessiner(); }); // pendant qu'on vise la boîte
    if (!window.CallItBoites) fetch(surSite('salle3d/boites/index.json')).then(r => r.json()).then(j => { window.CallItBoites = j; if (V.vue === 'res') dessiner(); }).catch(() => {});
    dessiner();
  }

  const baseRender = render;
  render = function (keepFocus) {
    if (DB && S.face && ici()) {
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      document.title = tr('Scanner un scellé') + ' · CallIt!';
      if (!PKM) { location.hash = '#/'; return; } // le catalogue des scellés est celui de Pokémon
      if (root && app.contains(root)) { dessiner(); return; }
      V.vue = 'cam'; V.res = null; V.err = '';
      monter();
      return;
    }
    if (root) { couperCam(); root = null; document.body.classList.remove('ss-plein'); }
    baseRender(keepFocus);
  };
  window.CallItScanScelle = { reconnaitre, chargerCatalogue, lireLangue, VERIF }; // pour les essais automatiques
  if (DB && S.face && ici()) render();
})();
