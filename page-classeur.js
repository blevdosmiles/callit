/* CallIt! · Une photo par page de classeur (26/12/2026, idée et maquette validées).
   Prise (contour de la page, alerte de reflet), page lue (chaque carte a sa marque : validée, à confirmer, pas trouvée), puis les
   questions, tout de suite ou à la fin. Les pages s'enchaînent pendant que les précédentes se lisent. La session et les cartes sont
   celles du scan d'album (scan-continu.js, SS.cl.pages) ; les photos restent dans le téléphone (base « callit-pages ») et sont
   effacées dès que la page n'a plus de question. */
(function () {
  'use strict';
  const S = () => window.CallItScanAlbum, SS = () => S().SS;
  const FMT = { '2x2': [2, 2], '3x3': [3, 3], '4x3': [4, 3] };
  const forme = () => FMT[SS().cl.format] || FMT['3x3'];
  const pages = () => { const cl = SS().cl; return cl ? (cl.pages = cl.pages || []) : []; };
  const LARGEUR = 640, HAUTEUR = 870, MARGE = 0.07; // une carte découpée, avec un peu de tour (la reconnaissance recale les bords)
  const E = { ecran: 'cam', page: null, liste: null, i: 0, apres: 'cam', stream: null, err: '', veille: 0, tour: 0, prise: false, cherche: false, agite: new Set() };
  let root = null;

  /* ---------- Photos gardées dans le téléphone ---------- */
  let base = null; const urls = new Map(), vifs = new Map(); // vifs : la photo reste lisible même si la base est refusée (navigation privée)
  const idb = () => base || (base = new Promise((ok, ko) => {
    if (typeof indexedDB === 'undefined') return ko(new Error('idb'));
    const r = indexedDB.open('callit-pages', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('blocked'));
  }));
  const faire = (mode, fn) => idb().then(db => new Promise((ok, ko) => { const t = db.transaction('p', mode), r = fn(t.objectStore('p')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ko(t.error); }));
  const range = (k, b) => { vifs.set(k, b); return faire('readwrite', st => st.put(b, k)).catch(() => {}); };
  const sors = k => (vifs.has(k) ? Promise.resolve(vifs.get(k)) : faire('readonly', st => st.get(k)).catch(() => null));
  function jette(k) { vifs.delete(k); if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } return faire('readwrite', st => st.delete(k)).catch(() => {}); }
  async function image(k) { if (!urls.has(k)) { const b = await sors(k); if (b && !urls.has(k)) urls.set(k, URL.createObjectURL(b)); } return urls.get(k) || ''; }
  // Les images d'un écran arrivent dès qu'elles sont lues : <img data-pc-im="clé">
  function poserImages() { if (root) for (const im of root.querySelectorAll('img[data-pc-im]')) if (!im.src) image(im.dataset.pcIm).then(u => { if (u) im.src = u; }); }
  const jettePage = p => { jette(p.id); p.cases.forEach((_, k) => jette(p.id + ':' + k)); };

  /* ---------- État d'une case : l lecture, v validée, w à confirmer, n pas trouvée, x poche vide ---------- */
  const carteDe = x => (x.it ? SS().items.find(it => it.id === x.it) : null);
  const statut = x => (x.e === 'v' ? (!carteDe(x) ? 'x' : x.lg || x.e1 ? 'w' : 'v') : x.e);
  const reste = p => p.cases.map((x, k) => ({ p, k, x })).filter(o => ['w', 'n'].includes(statut(o.x)));
  const restes = () => pages().flatMap(reste);
  const enLecture = () => pages().reduce((n, p) => n + p.cases.filter(x => x.e === 'l').length, 0);
  // Une page sans question : ses photos s'en vont. Celle qu'on regarde les garde jusqu'à ce qu'on la quitte.
  function menage() { for (const p of pages()) if (!p.net && !p.cherche && p.cases.length && !p.cases.some(x => x.e === 'l') && !reste(p).length) { p.net = 1; jettePage(p); } S().saveS(); }

  /* ---------- Reflets : une tache brûlée d'un seul tenant sur une carte ---------- */
  // d : pixels RGBA d'une petite image ; quads : cartes en fractions. Rend [{ k, x, y, r }] (centre et rayon en fractions de la largeur)
  function reflets(d, W, H, quads) {
    const vu = new Uint8Array(W * H), blanc = i => d[i * 4] >= 246 && d[i * 4 + 1] >= 246 && d[i * 4 + 2] >= 240, out = [];
    quads.forEach((q, k) => {
      const xs = q.map(p => p[0] * W), ys = q.map(p => p[1] * H), x0 = Math.max(0, Math.ceil(Math.min(...xs))), x1 = Math.min(W - 1, Math.floor(Math.max(...xs))), y0 = Math.max(0, Math.ceil(Math.min(...ys))), y1 = Math.min(H - 1, Math.floor(Math.max(...ys)));
      const aire = Math.max(1, (x1 - x0) * (y1 - y0)); let mieux = null;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W + x; if (vu[i] || !blanc(i)) continue;
        const pile = [i]; vu[i] = 1; let n = 0, sx = 0, sy = 0;
        while (pile.length) {
          const j = pile.pop(), jx = j % W, jy = (j / W) | 0; n++; sx += jx; sy += jy;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = jx + a, v = jy + b, m = v * W + u; if (u >= x0 && u <= x1 && v >= y0 && v <= y1 && !vu[m] && blanc(m)) { vu[m] = 1; pile.push(m); } }
        }
        if (!mieux || n > mieux.n) mieux = { n, x: sx / n / W, y: sy / n / H };
      }
      if (mieux && mieux.n / aire > 0.02) out.push({ k, x: mieux.x, y: mieux.y, part: mieux.n / aire, r: Math.max(0.05, Math.sqrt(mieux.n / Math.PI) / W * 1.5) });
    });
    return out.sort((a, b) => b.part - a.part);
  }
  function petite(src, w, h, large) { const c = document.createElement('canvas'); c.width = large; c.height = Math.max(1, Math.round(h * large / w)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); return { d: g.getImageData(0, 0, c.width, c.height).data, W: c.width, H: c.height }; }

  /* ---------- Découpe : chaque carte remise droite depuis la photo en pleine taille ---------- */
  function decoupe(g, W, H, q) {
    const f = CallItGrille.homographie(q.map(([x, y]) => [x * W, y * H])), m = MARGE, coins = [f(-m, -m), f(1 + m, -m), f(1 + m, 1 + m), f(-m, 1 + m)];
    const x0 = Math.max(0, Math.floor(Math.min(...coins.map(p => p[0])))), y0 = Math.max(0, Math.floor(Math.min(...coins.map(p => p[1]))));
    const w = Math.min(W, Math.ceil(Math.max(...coins.map(p => p[0]))) + 2) - x0, h = Math.min(H, Math.ceil(Math.max(...coins.map(p => p[1]))) + 2) - y0;
    const c = document.createElement('canvas'); c.width = LARGEUR; c.height = HAUTEUR; const o = c.getContext('2d'); if (w < 8 || h < 8) return c;
    const s = g.getImageData(x0, y0, w, h).data, R = o.createImageData(LARGEUR, HAUTEUR), t = R.data;
    for (let y = 0, j = 0; y < HAUTEUR; y++) for (let x = 0; x < LARGEUR; x++, j += 4) {
      const p = f((x + 0.5) / LARGEUR * (1 + 2 * m) - m, (y + 0.5) / HAUTEUR * (1 + 2 * m) - m), px = p[0] - x0 - 0.5, py = p[1] - y0 - 0.5; t[j + 3] = 255;
      if (px < 0 || py < 0 || px >= w - 1 || py >= h - 1) continue;
      const ix = px | 0, iy = py | 0, u = px - ix, v = py - iy, i = (iy * w + ix) * 4, b = i + w * 4;
      for (let k = 0; k < 3; k++) t[j + k] = (s[i + k] * (1 - u) + s[i + 4 + k] * u) * (1 - v) + (s[b + k] * (1 - u) + s[b + 4 + k] * u) * v;
    }
    o.putImageData(R, 0, 0); return c;
  }
  // Poche vide : presque la même teinte partout, sans dessin
  function pocheVide(cv) {
    const { d, W, H } = petite(cv, cv.width, cv.height, 32); let n = 0, s = 0, s2 = 0;
    for (let y = (H * 0.15) | 0; y < H * 0.85; y++) for (let x = 5; x < W - 5; x++) { const i = (y * W + x) * 4, l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; s += l; s2 += l * l; }
    return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) < 9;
  }
  const enJpeg = (c, q) => new Promise(ok => c.toBlob(ok, 'image/jpeg', q));

  /* ---------- Une photo de page ---------- */
  const pause = () => new Promise(ok => setTimeout(ok, 30));
  let seq = 0;
  async function nouvellePage(blob, place) {
    const cl = SS().cl, [co, ra] = forme(), P = { id: 'p' + Date.now().toString(36) + (seq++).toString(36), n: place != null ? place : pages().reduce((m, p) => Math.max(m, p.n + 1), 0), co, ra, r: 0.75, cartes: [], cases: [], cherche: true };
    let bmp; try { bmp = await createImageBitmap(blob); } catch (e) { toast(tr('Cette photo ne s’ouvre pas.')); return null; }
    const k = Math.min(1, 4200 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, W, H); if (bmp.close) bmp.close();
    if (SS().cl !== cl) return null;
    pages().push(P); pages().sort((a, b) => a.n - b.n); P.r = W / H;
    // La photo affichée : entière pendant la recherche, puis resserrée sur la page (une photo prise de haut laisse beaucoup de vide)
    const affiche = (x, y, w, h) => { const p = document.createElement('canvas'), kp = Math.min(1, 1000 / w); p.width = Math.round(w * kp); p.height = Math.round(h * kp); p.getContext('2d').drawImage(c, x, y, w, h, 0, 0, p.width, p.height); return enJpeg(p, 0.85); };
    await range(P.id, await affiche(0, 0, W, H));
    E.page = P; E.ecran = 'page'; dessine(); await pause();
    const t = CallItGrille.trouver(c, W, H, co, ra);
    const quads = t ? t.cartes : [], s = petite(c, W, H, 240), rf = new Map(reflets(s.d, s.W, s.H, quads).map(x => [x.k, 1]));
    P.flou = !t || t.note < 0.6 ? 1 : 0;
    const us = quads.flat().map(a => a[0]), vs = quads.flat().map(a => a[1]), m = 0.025;
    const bx = Math.max(0, Math.min(...us) - m), by = Math.max(0, Math.min(...vs) - m * W / H), bw = Math.min(1, Math.max(...us) + m) - bx, bh = Math.min(1, Math.max(...vs) + m * W / H) - by;
    if (quads.length && !P.flou) { const im = await affiche(bx * W, by * H, bw * W, bh * H); await jette(P.id); await range(P.id, im); P.r = bw * W / (bh * H); }
    const B = quads.length && !P.flou ? [bx, by, bw, bh] : [0, 0, 1, 1];
    P.cartes = quads.map(q => q.map(([u, v]) => [(u - B[0]) / B[2], (v - B[1]) / B[3]].map(z => Math.round(z * 1e4) / 1e4)));
    if (SS().cl === cl && pages().includes(P)) dessine();
    const xs = [];
    for (let i = 0; i < quads.length; i++) {
      const cv = decoupe(g, W, H, quads[i]), x = { e: pocheVide(cv) ? 'x' : 'l' };
      if (rf.has(i)) x.r = 'reflet'; else if (quads[i].some(([u, v]) => u < -0.01 || v < -0.01 || u > 1.01 || v > 1.01)) x.r = 'bord';
      xs.push(x); if (x.e === 'l') await range(P.id + ':' + i, await enJpeg(cv, 0.93));
      await pause();
    }
    c.width = c.height = 0;
    if (SS().cl !== cl || !pages().includes(P)) { jettePage(P); return null; } // session quittée ou photo reprise entre-temps
    P.cases = xs; delete P.cherche; S().saveS(); dessine(); file(); return P;
  }

  /* ---------- Lecture des cartes, l'une après l'autre, en fond ---------- */
  let lit = false;
  async function file() {
    if (lit) return; lit = true;
    try {
      for (;;) {
        const cl = SS().cl; if (!cl || !cl.page) break;
        const p = pages().find(q => q.cases.some(x => x.e === 'l')); if (!p) break;
        const k = p.cases.findIndex(x => x.e === 'l'), x = p.cases[k], b = await sors(p.id + ':' + k);
        const r = b ? await S().lirePhoto(b).catch(() => null) : null;
        if (SS().cl !== cl || !pages().includes(p) || x.e !== 'l') continue; // session quittée ou page reprise pendant la lecture
        if (b && window.CallItPartageScans) { x.pk = p.id + ':' + k; CallItPartageScans.garder(x.pk, b, 'classeur', 'album'); }
        pose(p, k, r);
        if (!p.cases.some(y => y.e === 'l')) finPage(p);
        S().saveS(); dessine(k);
      }
    } finally { lit = false; }
  }
  const caseNo = (p, k) => SS().cl.debut + p.n * p.co * p.ra + k;
  function pose(p, k, r) {
    const x = p.cases[k]; delete x.c;
    if (!r) { x.e = 'n'; return; }
    const o = S().caseLue(r.im, r.text, caseNo(p, k));
    if (o.it) { valide(x, o.it); return; }
    if (o.cands.length) { x.e = 'w'; x.c = o.cands.slice(0, 4); x.t = String(r.text || '').slice(0, 3000); } else x.e = 'n';
  }
  function valide(x, it) {
    if (x.pk && window.CallItPartageScans) CallItPartageScans.renommer(x.pk, it.id);
    const c = BYKEY.get(it.key); x.e = 'v'; x.it = it.id; delete x.c; delete x.t; E.agite.add(it.id);
    if (c && (c.f & 2)) x.e1 = 1; // existe en 1re édition : on demande pour le tampon
  }
  // Toute la page est lue : les langues douteuses se règlent d'après les voisines, sinon une question
  function finPage(p) { for (const x of p.cases) { const it = carteDe(x); if (it && it.ld && S().langueADemander(it)) x.lg = 1; else delete x.lg; } }
  function oublie(p) { const s = new Set(p.cases.map(x => x.it).filter(Boolean)); SS().items = SS().items.filter(it => !s.has(it.id)); jettePage(p); SS().cl.pages = pages().filter(q => q !== p); S().saveS(); }

  /* ---------- Caméra ---------- */
  async function camera() {
    if (E.stream || E.ouvre) { brancher(); return; }
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { E.err = 'nocam'; dessine(); return; }
    E.ouvre = true;
    try { E.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } }, audio: false }); E.err = ''; }
    catch (e) { E.err = e && e.name === 'NotAllowedError' ? 'refus' : 'nocam'; E.ouvre = false; dessine(); return; }
    E.ouvre = false;
    if (E.ecran !== 'cam' || !root || !root.isConnected) { couper(); return; }
    brancher();
    if (S().prepare) S().prepare().catch(() => {});
    if (typeof chargerAttaques === 'function') chargerAttaques();
  }
  function brancher() {
    const v = root && root.querySelector('#pc-video'); if (!v || !E.stream) return;
    if (v.srcObject !== E.stream) { v.srcObject = E.stream; v.play().catch(() => {}); }
    clearInterval(E.veille); E.veille = setInterval(veiller, 350);
  }
  function couper() { clearInterval(E.veille); E.veille = 0; if (E.stream) { E.stream.getTracks().forEach(t => t.stop()); E.stream = null; } }
  // Le cadre affiché et ses cartes, en fractions de l'image de la caméra (la vidéo remplit l'écran : object-fit cover)
  function guide() {
    const v = root.querySelector('#pc-video'), f = root.querySelector('.pc-guide'); if (!v || !f || !v.videoWidth) return null;
    const a = v.getBoundingClientRect(), b = f.getBoundingClientRect(), s = Math.max(a.width / v.videoWidth, a.height / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s;
    const ox = a.left + (a.width - w) / 2, oy = a.top + (a.height - h) / 2, [co, ra] = forme(), lx = b.width / co, ly = b.height / ra, q = [];
    for (let r = 0; r < ra; r++) for (let c = 0; c < co; c++) { const x = b.left + c * lx + lx * 0.05, y = b.top + r * ly + ly * 0.04, X = z => (z - ox) / w, Y = z => (z - oy) / h; q.push([[X(x), Y(y)], [X(x + lx * 0.9), Y(y)], [X(x + lx * 0.9), Y(y + ly * 0.92)], [X(x), Y(y + ly * 0.92)]]); }
    return { v, q, vers: (x, y) => [(x * w + ox - a.left) / a.width * 100, (y * h + oy - a.top) / a.height * 100], w: w / a.width * 100 };
  }
  function veiller() {
    if (E.ecran !== 'cam' || !root || !root.isConnected || document.hidden) return;
    const G = guide(); if (!G) return;
    const s = petite(G.v, G.v.videoWidth, G.v.videoHeight, 180), r = reflets(s.d, s.W, s.H, G.q)[0];
    E.tour = r ? Math.min(3, E.tour + 1) : Math.max(0, E.tour - 1); // deux images de suite : la bulle ne clignote pas
    const bulle = root.querySelector('.pc-bulle'), halo = root.querySelector('.pc-halo'); if (!bulle) return;
    const on = E.tour >= 2; if (bulle.classList.contains('on') !== on) { bulle.classList.toggle('on', on); bulle.firstElementChild.textContent = on ? tr('Reflet sur une carte') : ''; }
    halo.classList.toggle('on', on && !!r);
    if (r) { const [x, y] = G.vers(r.x, r.y); halo.style.cssText = `left:${x}%;top:${y}%;width:${Math.max(16, r.r * 2 * G.w)}%`; }
  }
  const borne = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error('lent')), ms))]);
  async function declenche() {
    if (E.prise) return; const v = root.querySelector('#pc-video'), piste = E.stream && E.stream.getVideoTracks()[0];
    if (!v || !v.videoWidth || !piste) return;
    E.prise = true; const d = root.querySelector('.pc-dec'); if (d) d.disabled = true;
    try {
      let b = null;
      if (window.ImageCapture) try { b = await borne(new ImageCapture(piste).takePhoto(), 5000); } catch (e) { b = null; }
      if (!b && Math.min(v.videoWidth, v.videoHeight) < 1400) { root.querySelector('#pc-natif').click(); return; } // image trop petite pour lire une carte : l'appareil photo du téléphone
      if (!b) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); b = await enJpeg(c, 0.94); }
      const place = E.reprise; E.reprise = null; couper();
      if (!(await nouvellePage(b, place))) { if (E.ecran === 'cam') dessine(); }
    } finally { E.prise = false; const e = root && root.querySelector('.pc-dec'); if (e) e.disabled = false; }
  }
  async function photos(fichiers) {
    const xs = [...fichiers].filter(f => /^image\//.test(f.type || 'image/')); if (!xs.length) return;
    couper(); for (const f of xs) { const place = E.reprise; E.reprise = null; await nouvellePage(f, place); if (!SS().cl) return; }
    if (E.ecran === 'cam') dessine();
  }

  /* ---------- Écrans ---------- */
  const texteReste = n => (n > 1 ? F('Voir les {0} restantes', n) : tr('Voir la dernière'));
  const haut = (titre, fin, plus = '') => `<div class="top"><button class="iconbtn" data-pc="retour" data-back aria-label="${esc(tr('Retour'))}">${icon('back')}</button><h1 class="title">${esc(titre)}</h1>${plus}${fin ? `<button class="btn small" data-pc="fin">${esc(tr('Terminer'))}</button>` : ''}</div>`;
  const champ = (id, txt, plus = '') => `<label class="btn">${esc(tr(txt))}<input type="file" accept="image/*" class="sr" id="${id}" ${plus}></label>`;
  const noPage = p => p.n + Math.floor(SS().cl.debut / (p.co * p.ra)) + 1;
  function htmlCam() {
    const [co, ra] = forme(), n = E.reprise != null ? E.reprise : pages().reduce((m, p) => Math.max(m, p.n + 1), 0), titre = F('Page {0}', n + Math.floor(SS().cl.debut / (co * ra)) + 1);
    if (E.err) return `<div class="sc pc">${haut(titre, pages().length, S().reglages('data-pc="regler"'))}<div class="pad"><div class="panel stack" style="gap:12px"><div>${esc(tr(E.err === 'refus' ? 'La caméra est bloquée pour CallIt!. Autorise-la dans les réglages du navigateur, ou choisis des photos de tes pages.' : 'Pas de caméra ici. Choisis des photos de tes pages.'))}</div><div class="row" style="gap:8px;flex-wrap:wrap">${champ('pc-photos', 'Choisir des photos', 'multiple').replace('class="btn"', 'class="btn primary"')}${E.err === 'refus' ? `<button class="btn" data-pc="reessai">${esc(tr('Réessayer'))}</button>` : ''}</div></div></div></div>`;
    return `<div class="sc pc pc-prise">${haut(titre, pages().length, S().reglages('data-pc="regler"'))}<div class="pc-cam"><video id="pc-video" playsinline muted autoplay></video>
      <div class="pc-guide" style="--co:${co};--ra:${ra};aspect-ratio:${co * 63 * 1.1} / ${ra * 88 * 1.08}">${'<i></i>'.repeat(co * ra)}</div><span class="pc-halo"></span>
      <div class="pc-bulle" role="status"><b></b><span>${esc(tr('Incline un peu le classeur, ou éloigne-toi de la lampe.'))}</span></div>
      <div class="pc-bas"><label class="pc-gal">${esc(tr('Mes photos'))}<input type="file" accept="image/*" multiple class="sr" id="pc-photos"></label><button class="pc-dec" data-pc="photo" aria-label="${esc(tr('Prendre la photo'))}"></button><input type="file" accept="image/*" capture="environment" class="sr" id="pc-natif" tabindex="-1" aria-hidden="true"></div></div></div>`;
  }
  const MOT = { l: 'en lecture', v: 'validée', w: 'à confirmer', n: 'pas trouvée', x: 'poche vide' };
  function htmlCase(p, k) {
    const x = p.cases[k], s = x ? statut(x) : 'l', q = p.cartes[k], it = x && carteDe(x), c = it && BYKEY.get(it.key);
    const X = q.map(a => a[0] * 100), Y = q.map(a => a[1] * 100), l = Math.min(...X), t = Math.min(...Y), dr = it && it.lang && !x.lg && !it.ld ? langFlag(it.lang) : ''; // langue pas encore sûre : pas de drapeau
    const bouge = dr && E.agite.delete(it.id) ? ' va' : '';
    return `<button class="pc-k ${s}" data-pc="case" data-k="${k}" ${'vwnx'.includes(s) ? '' : 'disabled'} style="left:${l}%;top:${t}%;width:${Math.max(...X) - l}%;height:${Math.max(...Y) - t}%" aria-label="${esc((c ? cardName(c) + ', ' : '') + tr(MOT[s]))}">${dr ? `<span class="pc-fl${bouge}">${dr}</span>` : ''}${s === 'l' || s === 'x' ? '' : `<span class="pc-et">${s === 'v' ? '✓' : s === 'w' ? '?' : '–'}</span>`}</button>`;
  }
  function htmlBas(p) {
    const n = e => p.cases.filter(x => statut(x) === e).length, r = restes().length, lus = p.cases.filter(x => x.e !== 'l').length;
    if (p.cherche) return `<p class="small" role="status">${esc(tr('Je cherche les cartes de la page…'))}</p>`;
    const mots = [['v', 'validée', 'validées'], ['w', 'à confirmer', 'à confirmer'], ['n', 'pas trouvée', 'pas trouvées']];
    return `<div class="pc-nb sr" aria-live="polite">${mots.map(([e, un, ns]) => `<span class="${e}"><b>${n(e)}</b> ${esc(tr(n(e) > 1 ? ns : un))}</span>`).join(' ')}</div>
      ${p.flou ? `<p class="small">${esc(tr('Le contour de la page se voit mal. Reprends la photo bien en face, avec toute la page.'))}</p>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap">${p.flou ? `<button class="btn primary" data-pc="reprendre">${esc(tr('Reprendre la photo'))}</button>` : ''}<button class="btn${p.flou ? '' : ' primary'}" data-pc="suivante">${esc(tr('Page suivante'))}</button>${r ? `<button class="btn" data-pc="voir">${esc(texteReste(r))}</button>` : ''}</div>
      <div class="between" style="min-height:24px">${p.flou ? '<span></span>' : `<button class="linkbtn small" data-pc="reprendre">${esc(tr('Reprendre la photo'))}</button>`}${lus < p.cases.length ? `<span class="small">${esc(F('Lecture : {0} sur {1}', lus, p.cases.length))}</span>` : ''}</div>`;
  }
  function htmlPage(p) {
    return `<div class="sc pc">${haut(F('Page {0}', noPage(p)), true)}<div class="pc-pg"><div style="--r:${p.r}"><img data-pc-im="${p.id}" alt="${esc(tr('La page photographiée'))}">${p.cartes.map((_, k) => htmlCase(p, k)).join('')}</div></div><div class="pad stack pc-suite" style="gap:12px">${htmlBas(p)}</div></div>`;
  }
  const sousTitre = c => [numLabel(c), setName(c.set)].filter(Boolean).join(' · ');
  function htmlQuestion() {
    const o = E.liste[E.i], { p, k, x } = o, it = carteDe(x), c = it && BYKEY.get(it.key), n = E.liste.length;
    const tete = (t, s, dr = '') => `<div class="pc-cf"><img data-pc-im="${p.id}:${k}" alt="${esc(tr('Ta photo'))}"><div><h2 class="h2">${esc(t)}</h2>${s || dr ? `<p>${esc(s)}${dr}</p>` : ''}</div></div>`;
    const but = (a, t, prim, v = '') => `<button class="btn${prim ? ' primary' : ''}" data-pc="${a}" data-v="${esc(v)}">${esc(t)}</button>`, ligne = h => `<div class="row" style="gap:8px;flex-wrap:wrap">${h}</div>`;
    let h;
    if (E.verif) h = tete(cardName(c), numLabel(c), langFlag(it.lang) || '') + ligne(but('oui', tr('C’est bien elle'), true) + but('non', tr('Ce n’est pas elle')));
    else if (x.e === 'w') {
      const cs = x.c.map(y => BYKEY.get(y)).filter(Boolean), memes = new Set(cs.map(y => cardName(y))).size === 1;
      const seul = new Set(cs.map(numLabel)).size === cs.length; // le numéro suffit à les distinguer
      h = tete(tr('Laquelle est-ce ?'), tr(x.r === 'reflet' ? 'Un reflet cache une partie de la carte.' : x.r === 'bord' ? 'Elle est coupée au bord de la photo.' : ''))
        + `<div class="pc-ch">${cs.map(y => `<button data-pc="choix" data-v="${esc(y.key)}">${cimg(y)}<b>${esc(memes ? numLabel(y) : cardName(y))}</b><span>${esc(memes ? setName(y.set) : seul ? numLabel(y) : sousTitre(y))}</span></button>`).join('')}</div>` + ligne(but('aucune', tr(cs.length === 2 ? 'Aucune des deux' : cs.length === 1 ? 'Ce n’est pas elle' : 'Aucune de ces cartes')));
    } else if (x.lg && c) h = tete(cardName(c), sousTitre(c)) + `<h3 class="pc-qq">${esc(tr('Quelle langue ?'))}</h3>` + ligne([...S().permises(c), ...(!SS().langs.length && !c.langs.includes('ja') && S().jumelle(c, 'ja') ? ['ja'] : [])].map(l => `<button class="btn pc-lg" data-pc="langue" data-v="${l}">${langFlag(l) || ''}${esc(S().langName(l))}</button>`).join(''));
    else if (x.e1 && c) {
      const autres = p.cases.filter(y => y.e1).length > 1;
      h = tete(cardName(c), sousTitre(c)) + `<h3 class="pc-qq">${esc(tr('Y a-t-il le tampon « Edition 1 » à gauche, sous l’image ?'))}</h3>` + ligne(but('ed', tr('Non'), true, '0') + but('ed', tr('Oui, 1re édition'), false, '1')) + (autres ? `<button class="linkbtn small" data-pc="ed" data-v="toutes" style="justify-self:start">${esc(tr('Non pour toute la page'))}</button>` : '');
    } else h = tete(tr(E.lit ? 'Je lis ta photo…' : E.cherche ? 'Chercher par son nom' : 'Carte pas trouvée'), tr(x.r === 'reflet' ? 'Un reflet cache une partie de la carte.' : x.r === 'bord' ? 'Elle est coupée au bord de la photo.' : ''))
      + (E.cherche ? `<input type="search" id="pc-nom" class="pc-champ" placeholder="${esc(tr('Nom ou numéro'))}" aria-label="${esc(tr('Chercher par son nom'))}" autocomplete="off"><div class="pc-ch" id="pc-res"></div>` : '')
      + ligne(champ('pc-une', 'Photographier cette carte', 'capture="environment"').replace('class="btn"', `class="btn${E.cherche ? '' : ' primary'}"`) + (E.cherche ? '' : but('cherche', tr('Chercher par son nom'))) + (x.la ? '' : but('vide', tr('Poche vide'))));
    const pied = E.verif ? '' : `<button class="linkbtn small" data-pc="passer" style="justify-self:start">${esc(tr('Plus tard'))}</button>`;
    return `<div class="sc pc">${haut(E.verif ? F('Page {0}', noPage(p)) : F('{0} sur {1}', E.i + 1, n))}<div class="pad pc-q">${h}${pied}</div></div>`;
  }
  function vue(r) {
    root = r; if (!E.repris) { E.repris = true; const p = pages().slice(-1)[0]; for (const q of [...pages()]) if (q.cherche) { SS().cl.pages = pages().filter(z => z !== q); jettePage(q); } if (p && pages().includes(p) && p.cases.some(x => x.e === 'l')) { E.page = p; E.ecran = 'page'; } file(); }
    dessine();
  }
  function dessine(k) {
    if (!root || !root.isConnected || S().V.view !== 'page' || !SS().cl) { if (root && root.isConnected && S().V.view === 'fin') S().draw(); return; }
    if (E.ecran === 'page' && !pages().includes(E.page)) E.ecran = 'cam';
    if (E.ecran === 'cam') { if (!root.querySelector('#pc-video') || E.err) root.innerHTML = htmlCam(); if (!E.err) camera(); return; }
    couper();
    if (E.ecran === 'page') {
      const p = E.page, boite = root.querySelector('.pc-pg > div');
      const fini = !p.cases.some(x => x.e === 'l');
      if (k != null && boite && boite.firstElementChild.dataset.pcIm === p.id) { p.cartes.forEach((_, i) => { const b = root.querySelector(`.pc-k[data-k="${i}"]`), s = p.cases[i] ? statut(p.cases[i]) : 'l'; if (b && (fini || !b.classList.contains(s))) b.outerHTML = htmlCase(p, i); }); root.querySelector('.pc-suite').innerHTML = htmlBas(p); return; }
      root.innerHTML = htmlPage(p);
    } else if (k == null) { if (!E.liste || !E.liste[E.i]) { finQuestions(); return; } root.innerHTML = htmlQuestion(); window.scrollTo(0, 0); }
    poserImages();
  }

  /* ---------- Questions ---------- */
  function questions(xs, apres) { if (!xs.length) return false; Object.assign(E, { liste: xs, i: 0, apres, ecran: 'quest', verif: false, cherche: false }); dessine(); return true; }
  function suite() { // la même carte peut avoir une 2e question (langue, puis 1re édition)
    S().saveS(); E.cherche = false; const o = E.liste[E.i];
    if (E.verif) { E.verif = false; if (o.x.e === 'v') { finQuestions(); return; } }
    else if (!['w', 'n'].includes(statut(o.x))) E.i++;
    while (E.liste[E.i] && !['w', 'n'].includes(statut(E.liste[E.i].x))) E.i++;
    dessine();
  }
  function finQuestions() {
    E.liste = null; E.verif = false;
    if (E.apres === 'fin') { menage(); couper(); S().V.view = 'fin'; S().draw(); return; }
    E.ecran = E.apres === 'page' && pages().includes(E.page) && !E.page.net ? 'page' : 'cam'; if (E.ecran === 'cam') menage(); dessine();
  }
  function terminer() { if (!questions(restes(), 'fin')) { menage(); couper(); S().V.view = 'fin'; S().draw(); } }
  function regler() { couper(); if (E.ecran === 'page') menage(); E.ecran = 'cam'; E.repris = false; S().V.view = 'setup'; S().draw(); }
  const cour = () => E.liste && E.liste[E.i];
  function choisir(key) {
    const { p, k, x } = cour(), c = BYKEY.get(key), it = c && S().caseChoisie(c, x.t || '', caseNo(p, k)); if (!it) return;
    valide(x, it); if (it.ld && S().langueADemander(it)) x.lg = 1; suite();
  }
  async function uneCarte(f) {
    const o = cour(); if (!f || !o) return; E.lit = true;
    await range(o.p.id + ':' + o.k, f); if (urls.has(o.p.id + ':' + o.k)) { URL.revokeObjectURL(urls.get(o.p.id + ':' + o.k)); urls.delete(o.p.id + ':' + o.k); }
    dessine();
    const r = await S().lirePhoto(f).catch(() => null); E.lit = false;
    if (cour() !== o || o.x.e !== 'n') return;
    delete o.x.r; pose(o.p, o.k, r); const it = carteDe(o.x); if (it && it.ld && S().langueADemander(it)) o.x.lg = 1;
    if (o.x.e === 'n') toast(tr('Toujours pas trouvée : cherche-la par son nom.'));
    suite();
  }
  function chercher() { E.cherche = true; dessine(); const i = root.querySelector('#pc-nom'); if (i) i.focus(); } // le nom, tout de suite (01/01/2027)
  let attente = 0;
  function cherche(q) {
    clearTimeout(attente); attente = setTimeout(() => {
      const b = root && root.querySelector('#pc-res'); if (!b) return; q = q.trim();
      const m = q.length > 1 ? S().byCode(q) : null, xs = q.length > 1 ? [...new Set([...(m ? [].concat(m) : []), ...(searchCards(new URLSearchParams({ q })) || [])])].filter(c => c && c.key && !c.x).slice(0, 6) : [];
      b.innerHTML = xs.map(c => `<button data-pc="choix" data-v="${esc(c.key)}">${cimg(c)}<b>${esc(cardName(c))}</b><span>${esc(sousTitre(c))}</span></button>`).join('') || (q.length > 1 ? `<p class="small">${esc(tr('Aucune carte trouvée.'))}</p>` : '');
    }, 180);
  }

  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-pc]'); if (!el || !root || !root.contains(el) || !SS().cl) return;
    const a = el.dataset.pc, v = el.dataset.v, o = cour();
    if (a === 'photo') declenche();
    else if (a === 'reessai') { E.err = ''; dessine(); }
    else if (a === 'fin') terminer();
    else if (a === 'retour') {
      if (E.ecran === 'quest') { if (E.apres === 'fin') E.apres = 'cam'; finQuestions(); }
      else if (pages().length) regler();
      else { couper(); S().fermer(); } // rien de photographié : on ressort, sans passer par les réglages
    } else if (a === 'regler') regler();
    else if (a === 'suivante') { E.ecran = 'cam'; E.reprise = null; menage(); dessine(); }
    else if (a === 'reprendre') { const p = E.page; E.reprise = p.n; oublie(p); E.page = null; E.ecran = 'cam'; dessine(); }
    else if (a === 'voir') { const ici = reste(E.page); questions([...ici, ...restes().filter(z => z.p !== E.page)], 'page'); }
    else if (a === 'case') { const p = E.page, k = +el.dataset.k, x = p.cases[k], s = statut(x); if (s === 'x') { x.e = 'n'; delete x.it; } questions([{ p, k, x }], 'page'); if (s === 'v') { E.verif = true; dessine(); } }
    else if (!o) return;
    else if (a === 'choix') choisir(v);
    else if (a === 'aucune') { o.x.e = 'n'; o.x.la = 1; delete o.x.c; S().saveS(); chercher(); } // la : il y a bien une carte, pas de « Poche vide »
    else if (a === 'cherche') chercher();
    else if (a === 'vide') { o.x.e = 'x'; suite(); }
    else if (a === 'langue') { S().langueDite(carteDe(o.x), v); delete o.x.lg; suite(); }
    else if (a === 'ed') {
      if (v === 'toutes') for (const y of o.p.cases) delete y.e1;
      else { const it = carteDe(o.x); if (it) { if (v === '1') it.e1 = 1; else delete it.e1; } delete o.x.e1; }
      suite();
    } else if (a === 'oui') suite();
    else if (a === 'non') { SS().items = SS().items.filter(it => it.id !== o.x.it); delete o.x.it; delete o.x.lg; delete o.x.e1; o.x.e = 'n'; o.x.la = 1; E.verif = false; S().saveS(); chercher(); }
    else if (a === 'passer') { E.i++; E.cherche = false; dessine(); }
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!root || !root.contains(el) || !el.files) return;
    if (el.id === 'pc-photos' || el.id === 'pc-natif') { const xs = [...el.files]; el.value = ''; photos(xs); }
    else if (el.id === 'pc-une') { const f = el.files[0]; el.value = ''; uneCarte(f); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'pc-nom') cherche(e.target.value); });

  // Écran de fin : ce qui reste à lire ou à voir
  function resteHtml() {
    const l = enLecture(), n = restes().length; if (!l && !n) return '';
    return `<div class="pad"><div class="panel between" style="gap:12px;margin-top:12px"><span>${esc(l ? F(l > 1 ? 'Lecture en cours : encore {0} cartes' : 'Lecture en cours : encore {0} carte', l) : F(n > 1 ? '{0} cartes ne sont pas confirmées' : '{0} carte n’est pas confirmée', n))}</span>${!l && n ? `<button class="btn small" data-sc="pagesreste">${esc(tr('Les voir'))}</button>` : ''}</div></div>`;
  }
  // Session finie ou recommencée : plus rien ne reste dans le téléphone
  function vider() { if (SS().cl) SS().cl.pages = []; couper(); Object.assign(E, { ecran: 'cam', page: null, liste: null, reprise: null, repris: false, err: '' }); vifs.clear(); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); faire('readwrite', st => st.clear()).catch(() => {}); }
  window.CallItPages = { vue, couper, vider, resteHtml, enLecture, terminer: () => { S().V.view = 'page'; terminer(); } };
})();
