/* CallIt! · Scanner mon album (scan en continu) : la caméra reste ouverte, on passe ses cartes l'une après l'autre.
   Le bouton de scan propose d'abord « Une carte » (photo, puis fiche et centrage) ou « Mon album » (cet écran).
   Avant de commencer : langue et état par défaut, et si l'appli doit les demander à chaque carte.
   Chaque carte reconnue avec certitude (numéro ET nom lus, voir matchScan dans app/scan-trouver.js) s'ajoute à la session :
   sa cote s'affiche en grand et le total de la session monte. À la fin, on relit la liste, on retire ce qui ne va pas,
   puis on ajoute tout à sa collection en un geste. Rien n'est ajouté à la collection sans ce dernier geste.
   La lecture se fait dans le téléphone (même lecteur de texte que le scan d'une photo) : aucune image n'est envoyée.
   Sans caméra (ordinateur, autorisation refusée), on peut choisir plusieurs photos d'un coup : même session, même total.
   Réutilise les fonctions de app/ (getOcr, matchScan, ownValue, cimg, collection…) et inscrit son écran (ecran, app/ma-collection.js). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof matchScan !== 'function') return;

  const route = () => ADR.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const isScan = () => route() === 'scan';

  /* ---------- La session, gardée sur l'appareil (rien n'est perdu si la page se recharge) ---------- */
  // « Me demander l'état des cartes à 5 € ou plus » est coché d'office (modèle d'écran du 27/11/2026)
  const SS = Object.assign({ items: [], cond: 'NM', lang: '', askLang: false, askCond: true, cl: null, pourLive: false, langs: [] }, load('scanSession', {}));
  if (!Array.isArray(SS.langs)) SS.langs = [];
  if (!Array.isArray(SS.items)) SS.items = [];
  const saveS = () => save('scanSession', { items: SS.items, cond: SS.cond, lang: SS.lang, askLang: SS.askLang, askCond: SS.askCond, cl: SS.cl, pourLive: !!SS.pourLive, langs: SS.langs });

  /* Photo qui part toute seule et plusieurs langues au départ (en ligne le 26/12/2026).
     Pour revenir à l'ancien scan sur un appareil : localStorage photoAuto = 0. */
  const AUTO = (() => { try { return localStorage.getItem('photoAuto') !== '0'; } catch (e) { return true; } })();
  if (!AUTO && SS.langs.length) { SS.langs = []; }
  // Langues possibles d'une carte : les siennes, réduites à celles cochées avant de commencer (toutes si aucune ne va)
  const permises = c => { const ls = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'], xs = SS.langs.length ? ls.filter(l => SS.langs.includes(l)) : ls; return xs.length ? xs : ls; };
  // Région (japonaise ou occidentale) quand toutes les langues cochées en font partie, sinon ''
  const regChoisie = () => { const g = new Set((SS.lang ? [SS.lang] : SS.langs).map(l => (ASIA.has(l) ? 'ja' : 'en'))); return g.size === 1 ? [...g][0] : ''; };
  // Cocher ou décocher une langue ; une seule cochée = SS.lang, comme avec l'ancien choix unique
  function cocheLangue(l) { SS.langs = SS.langs.includes(l) ? SS.langs.filter(x => x !== l) : [...SS.langs, l]; SS.lang = SS.langs.length === 1 ? SS.langs[0] : ''; saveS(); }

  /* ---------- Scanner un vrai classeur (13/12/2026) : chaque carte reconnue prend la case suivante, en S
     (vers la droite, puis vers la gauche à la rangée d'après), ou la case touchée (« Je choisis »). « Case vide » saute
     une poche. À la fin, les cartes ajoutées à la collection sont posées à leur place dans le classeur (classeurs.js). ---------- */
  const FMT = { '2x2': [2, 2], '3x3': [3, 3], '4x3': [4, 3] };
  const clPar = () => { const f = FMT[SS.cl.format] || FMT['3x3']; return { co: f[0], ra: f[1], par: f[0] * f[1] }; };
  const pris = () => new Set(live().filter(it => it.case != null).map(it => it.case).concat(SS.cl.vides || [], [...FILE, ...DOUTE].filter(p => p.case != null).map(p => p.case)));
  // la case de la k-ième poche en S, à partir de la première case du scan
  const caseS = k => { const { co, par } = clPar(), p = Math.floor(k / par), q = k % par, r = Math.floor(q / co), c = q % co; return SS.cl.debut + p * par + r * co + (r % 2 ? co - 1 - c : c); };
  function caseCourante() {
    if (SS.cl.force != null && !pris().has(SS.cl.force)) return SS.cl.force;
    const t = pris(); for (let k = 0; k < 1000; k++) { const i = caseS(k); if (!t.has(i)) return i; }
    return SS.cl.debut;
  }
  function clHtml() {
    if (!SS.cl) return '';
    const { co, par } = clPar(), cur = caseCourante(), p0 = SS.cl.debut + Math.floor((cur - SS.cl.debut) / par) * par;
    const parCase = new Map(live().filter(it => it.case != null).map(it => [it.case, it])), vides = new Set(SS.cl.vides || []), main = SS.cl.ordre === 'main';
    const cell = i => {
      const it = parCase.get(i), c = it && BYKEY.get(it.key), n = i - p0 + 1;
      const cls = 'sc-cl-c' + (i === cur ? ' cur' : '') + (vides.has(i) ? ' vide' : '');
      const inner = c ? cimg(c) : vides.has(i) ? esc(tr('vide')) : n;
      return main && !c ? `<button type="button" class="${cls}" data-sc="clcase" data-v="${i}" aria-label="${esc(F('Case {0}', n))}">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
    };
    const page = Math.floor((p0) / par) + 1;
    return `<div class="sc-cl"><div class="sc-cl-g" style="--co:${co}">${Array.from({ length: par }, (_, k) => cell(p0 + k)).join('')}</div>
      <div class="sc-cl-t"><b>${esc(F('Page {0} · case {1}', page, cur - p0 + 1))}</b><span class="small">${esc(tr(main ? 'Touche une case, puis montre sa carte.' : 'Montre la carte de cette poche : elle se place toute seule, puis on passe à la suivante.'))}</span>
      <span class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn small" data-sc="clvide">${esc(tr('Case vide'))}</button><button type="button" class="linkbtn small" data-sc="clordre">${bi(main, esc(tr('Je choisis la case')), esc(tr('Automatique')))}</button></span></div></div>`;
  }
  let seq = 0;
  const FILE = [], DOUTE = []; // photos prises : à lire, puis à vérifier par la personne
  const newId = () => Date.now().toString(36) + (seq++ % 46656).toString(36).padStart(3, '0') + Math.random().toString(36).slice(2, 4);
  const live = () => SS.items.filter(it => BYKEY.has(it.key));
  // Valeur d'un exemplaire de la session : la même règle que la collection (cote, état, langue), dans la devise affichée
  const valOf = it => { const c = BYKEY.get(it.key), e = c && ownValue({ lang: it.lang, cond: it.cond || SS.cond, rev: false, grader: '' }, c); return e ? e.u : null; };
  const total = () => live().reduce((s, it) => s + (valOf(it) || 0), 0);
  const nCards = n => F(n > 1 ? '{0} cartes' : '{0} carte', n); // « 14 cartes · 2 513 € » restait en français dans les autres langues (24/12/2026)
  const langName = l => tr(LANG[l] ? LANG[l].name : l);

  /* ---------- État de l'écran ---------- */
  // Seuils ronds dans la monnaie de la personne, 5 et 20 € (24/12/2026 : « 5 € » s'affichait aussi en livres et en francs suisses)
  const seuil = e => {
    const x = Math.log10(e * (rate(userCur()) || 1)), n = 10 ** Math.floor(x), loin = v => Math.abs(Math.log10(v) - x);
    return [n, 2 * n, 5 * n, 10 * n].reduce((a, b) => (loin(b) < loin(a) ? b : a));
  };
  const seuilTxt = e => money(seuil(e), rate(userCur()) ? null : 'EUR', 0);
  const V = { askC: false, ask: null, gone: 0, view: 'setup', stream: null, err: '', busy: false, on: false, hint: '', again: null, photos: 0, pop: null, popT: 0, ref: null, lastSig: null };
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
    if (!V.on) { V.on = true; loop(); }
    // Le lecteur se charge pendant qu'on cadre la première carte. S'il n'est pas prêt en 6 s (lecteur muet sur certains
    // téléphones), la session se fait au dessin seul dès la première carte, sans attente.
    // Pendant qu'il se charge, les cartes sont lues au dessin seul (sans attente), puis le texte s'ajoute dès qu'il est prêt.
    if (!lecteurPret && !sansTexte) {
      const t0 = Date.now();
      getOcr().then(() => { lecteurPret = true; if (Date.now() - t0 > 6000) releve('lent', 'lecteur'); }, () => { sansTexte = true; releve('panne', 'lecteur'); });
      // toujours pas prêt après 20 s : dessin seul pour la session (lecteur muet sur certains téléphones)
      setTimeout(() => { if (!lecteurPret && !sansTexte) { sansTexte = true; releve('muet', 'lecteur'); } }, 20000);
    }
    if (typeof chargerAttaques === 'function') chargerAttaques();
  }
  function stopCam() {
    V.on = false; if (window.CallItPages) CallItPages.couper();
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

  /* Petite empreinte du cadre (16 × 22 gris, lumière égalisée) : sert à savoir si la carte a bougé ou changé, sans rien lire.
     Mesures sur 40 photos (09/12/2026) : même carte tenue à la main ≈ 0,15-0,25 ; lumière ou bruit < 0,05 ;
     deux cartes différentes ≥ 0,6 dans 95 % des cas. */
  const SIG_W = 16, SIG_H = 22, BOUGE = 0.22, PAREIL = 0.45;
  let sigCv = null;
  function sigFrame() {
    const vid = root && root.querySelector('#sc-video'), fr = root && root.querySelector('.sc-frame');
    if (!vid || !fr || !vid.videoWidth) return null;
    const vb = vid.getBoundingClientRect(), fb = fr.getBoundingClientRect();
    const s = Math.max(vb.width / vid.videoWidth, vb.height / vid.videoHeight);
    const ox = (vb.width - vid.videoWidth * s) / 2, oy = (vb.height - vid.videoHeight * s) / 2;
    const sx = Math.max(0, (fb.left - vb.left - ox) / s), sy = Math.max(0, (fb.top - vb.top - oy) / s);
    const sw = Math.min(vid.videoWidth - sx, fb.width / s), sh = Math.min(vid.videoHeight - sy, fb.height / s);
    if (sw < 20 || sh < 20) return null;
    if (!sigCv) { sigCv = document.createElement('canvas'); sigCv.width = SIG_W; sigCv.height = SIG_H; }
    const g = sigCv.getContext('2d', { willReadFrequently: true });
    g.drawImage(vid, sx, sy, sw, sh, 0, 0, SIG_W, SIG_H);
    const px = g.getImageData(0, 0, SIG_W, SIG_H).data, n = SIG_W * SIG_H, a = new Float32Array(n);
    let m = 0; for (let i = 0; i < n; i++) { a[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11; m += a[i]; }
    m /= n; let v = 0; for (let i = 0; i < n; i++) v += (a[i] - m) ** 2;
    const sd = Math.sqrt(v / n) + 8; for (let i = 0; i < n; i++) a[i] = (a[i] - m) / sd;
    return a;
  }
  const ecart = (a, b) => { if (!a || !b || a.length !== b.length) return 9; let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
  // La carte qu'on vient de traiter (ajoutée, passée, doublon refusé) : tant qu'elle reste dans le cadre, on ne la relit pas
  const retenir = () => { V.ref = V.lastSig || null; };

  // Lit le cadre, encore et encore, tant que l'écran est ouvert
  async function loop() {
    if (AUTO) return boucleAuto();
    while (V.on && isScan() && V.view === 'cam') {
      if (document.hidden || V.ask) { await wait(300); continue; }
      /* Avant de lire (09/12/2026 : « le scan continue si on ne déplace pas vite le téléphone ») :
         1. la carte qu'on vient de traiter est toujours là → on ne relit rien, on attend la suivante ;
         2. le cadre bouge (carte qu'on retire ou qu'on pose, téléphone qu'on déplace) → on attend qu'il soit immobile. */
      const s1 = sigFrame();
      if (s1 && V.ref) {
        if (ecart(s1, V.ref) < PAREIL) { if (V.hint !== 'Carte suivante !') { V.hint = 'Carte suivante !'; drawHint(); } await wait(250); continue; }
        V.ref = null; // une autre carte (ou plus de carte) dans le cadre
      }
      if (s1) {
        await wait(160);
        const s2 = sigFrame();
        if (s2 && ecart(s1, s2) > BOUGE) { V.seen = null; await wait(120); continue; }
        V.lastSig = s2 || s1;
      }
      const cv = grabFrame();
      if (!cv) { await wait(300); continue; }
      try {
        await traiter(grabFrame(true), cv, false);
      } catch (e) { V.hint = 'Lecture impossible pour l’instant. Réessaie dans un instant.'; drawHint(); await wait(1200); }
      await wait(150);
    }
  }
  /* ---------- Photo qui part toute seule (26/12/2026 : « quand est-ce que la photo est prise ? ») ----------
     Quatre conditions : les 4 bords d'une carte dans le cadre, une carte différente de la précédente, une image immobile, une
     image nette. Une icône passe au vert à chaque étape, puis la photo rejoint la liste et se lit là. Rien n'est envoyé. */
  const A = { pas: 70, icone: 130, plein: 450, marge: 0.15, net: 0.085, flou: 1600, file: 6 };
  /* Les 4 bords autour du cadre affiché : 4 lignes droites sur presque toute leur longueur, aux proportions d'une carte.
     Le dessin de la carte ne compte pas (264 AR, SIR, reprints et Mew RGB posés sur 4 fonds : 264 trouvés ; 798 images sans
     carte, trop loin ou à moitié dehors : 0). Reste possible : le cadre à cheval entre deux cartes l'une au-dessus de l'autre. */
  function bordsCadre(px, w, h, c) {
    const N = w * h, GX = new Float32Array(N), GY = new Float32Array(N), cw = c[2] - c[0], ch = c[3] - c[1];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; let a = 0, b = 0;
      for (let k = 0; k < 3; k++) { const u = Math.abs(px[(i + 1) * 4 + k] - px[(i - 1) * 4 + k]), v = Math.abs(px[(i + w) * 4 + k] - px[(i - w) * 4 + k]); if (u > a) a = u; if (v > b) b = v; }
      GX[i] = a; GY[i] = b;
    }
    // part du côté suivie par un contour, pour une droite placée en p et penchée de d
    const suit = (vert, p, d) => {
      const a = vert ? c[1] + ch * 0.1 : c[0] + cw * 0.1, b = vert ? c[3] - ch * 0.1 : c[2] - cw * 0.1; let n = 0, t = 0;
      for (let s = a; s <= b; s += 1.5) {
        const z = Math.round(p + d * ((s - a) / (b - a) - 0.5)), r = Math.round(s); t++;
        if (z < 1 || z >= (vert ? w : h) - 1) continue;
        const i = vert ? r * w + z : z * w + r, g = vert ? GX[i] : GY[i];
        if (g > 18 && g > (vert ? GY[i] : GX[i])) n++;
      }
      return n / t;
    };
    const cote = (vert, p0) => {
      const L = [], j = cw * 0.1;
      for (let p = Math.round(p0 - j); p <= p0 + j; p++) { let m = 0; for (let d = -5; d <= 5; d++) m = Math.max(m, suit(vert, p, d)); if (m >= 0.5) L.push([p, m]); }
      return L.filter(([p, n]) => !L.some(([q, k]) => Math.abs(q - p) <= 2 && (k > n || (k === n && q < p))));
    };
    const G = cote(true, c[0]); if (!G.length) return null;
    const D = cote(true, c[2]); if (!D.length) return null;
    const H = cote(false, c[1]), B = cote(false, c[3]); let best = null;
    for (const g of G) for (const d of D) for (const t of H) for (const b of B) {
      if (Math.abs((b[0] - t[0]) / (d[0] - g[0]) / (88 / 63) - 1) > 0.05) continue;
      const n = (g[1] + d[1] + t[1] + b[1]) / 4; if (!best || n > best.n) best = { n, q: [g[0], t[0], d[0], b[0]] };
    }
    return best && best.n >= 0.6 ? best.q : null;
  }
  // Le cadre dans l'image de la caméra
  function zone() {
    const vid = root && root.querySelector('#sc-video'), fr = root && root.querySelector('.sc-frame'); if (!vid || !fr || !vid.videoWidth) return null;
    const vb = vid.getBoundingClientRect(), fb = fr.getBoundingClientRect(), s = Math.max(vb.width / vid.videoWidth, vb.height / vid.videoHeight);
    return { vid, x: (fb.left - vb.left - (vb.width - vid.videoWidth * s) / 2) / s, y: (fb.top - vb.top - (vb.height - vid.videoHeight * s) / 2) / s, w: fb.width / s, h: fb.height / s };
  }
  const petite = document.createElement('canvas'), loupe = document.createElement('canvas');
  // Carte dans le cadre : ses bords ; 'loin' si elle est là mais trop petite ; null sinon
  function voirCarte(z, loin) {
    const m = A.marge * z.w, W = petite.width = 156, k = W / (z.w + 2 * m), H = petite.height = Math.round((z.h + 2 * m) * k), g = petite.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#888'; g.fillRect(0, 0, W, H); g.drawImage(z.vid, z.x - m, z.y - m, z.w + 2 * m, z.h + 2 * m, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, c = f => { const a = z.w * k * f / 2, b = z.h * k * f / 2; return [W / 2 - a, H / 2 - b, W / 2 + a, H / 2 + b]; };
    return bordsCadre(px, W, H, c(1)) || (loin && (bordsCadre(px, W, H, c(0.8)) || bordsCadre(px, W, H, c(0.65))) ? 'loin' : null);
  }
  // Netteté : part du détail très fin dans le détail, mesurée sur trois bandes de la carte (le bougé et le flou effacent le fin)
  function nettete(z) {
    const W = loupe.width = 600, H = loupe.height = 72, g = loupe.getContext('2d', { willReadFrequently: true }), e = 860 / z.w; let top = 0;
    for (const f of [0.2, 0.5, 0.82]) {
      g.drawImage(z.vid, z.x + z.w * 0.15, z.y + z.h * f - 36 / e, W / e, H / e, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, v = i => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; let a = 0, b = 0;
      for (let y = 0; y < H; y += 3) for (let x = 8; x < W - 8; x++) { const i = y * W + x, c = 2 * v(i); a += Math.abs(c - v(i - 1) - v(i + 1)); b += Math.abs(c - v(i - 8) - v(i + 8)); }
      const n = H / 3 * (W - 16); top = Math.max(top, (a / n) / (b / n + 2));
    }
    return top;
  }
  const dit = t => { if (V.hint !== t) { V.hint = t; drawHint(); } };
  /* Ce que l'appli vérifie, écrit sur l'image : chaque case passe au vert quand c'est bon, puis la photo part (26/12/2026 ;
     avant, un trait vert autour du cadre, trop rapide pour être suivi). Trois cases : la photo, elle, se voit au flash. */
  const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ETAPES = [['Cadre', ic('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>')], ['Stable', ic('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9v6M21 9v6"/>')], ['Nette', ic('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>')]];
  const COCHE = ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'); // remplace l'icône quand c'est bon : pas seulement une couleur
  const etapesHtml = () => `<div class="sc-etapes" aria-hidden="true">${ETAPES.map(([n, d]) => `<span>${d}${COCHE}${esc(tr(n))}</span>`).join('')}</div>`;
  const etape = n => {
    const box = root && root.querySelector('.sc-etapes'); if (!box) return;
    [...box.children].forEach((x, i) => x.classList.toggle('ok', i < n));
    root.querySelector('.sc-frame').classList.toggle('ok', n === ETAPES.length);
  };
  let vides = 0, numPhoto = 0;
  async function boucleAuto() {
    let q0 = null, s0 = null, debut = 0, sans = 0, trou = 0, n = 0, vu = 0, plein = 0;
    const pose = () => { q0 = s0 = null; debut = n = 0; if (performance.now() > plein) etape(0); };
    vides = 0;
    while (V.on && isScan() && V.view === 'cam') {
      await wait(A.pas);
      if (document.hidden || V.ask || V.finir) { pose(); continue; }
      const z = zone(); if (!z) continue;
      if (FILE.length >= A.file) { pose(); dit('Je finis de lire tes photos…'); continue; }
      const q = voirCarte(z, sans >= 6), s = sigFrame();
      // un reflet peut cacher un bord un instant : une seule image sans bords ne remet pas tout à zéro
      if (!q && q0 && !trou) { trou = 1; continue; }
      if (!q || q === 'loin') { sans++; vides++; pose(); if (sans >= 4) { V.ref = null; dit(q ? 'Rapproche-toi' : 'Place la carte dans le cadre'); } continue; }
      sans = trou = 0;
      if (V.ref && s) { if (ecart(s, V.ref) < PAREIL) { pose(); dit('Carte suivante !'); continue; } V.ref = null; }
      const t = performance.now();
      if (!q0 || ecart(s, s0) > BOUGE) { if (q0) dit('Ne bouge plus'); plein = 0; pose(); q0 = q; s0 = s; debut = vu = t; n = 1; etape(1); continue; }
      // Une case à la fois, assez longtemps pour la voir : 1 cadre, 2 stable, 3 nette
      if (t - vu < A.icone) continue;
      if (n < 3) {
        // La mise au point ne fera pas mieux au bout d'un moment : la photo part quand même, la lecture dira si elle suffit
        if (n === 2 && nettete(z) < A.net && t - debut < A.flou) { if (t - debut > 600) dit('Trop flou'); continue; }
        etape(++n); vu = t; dit('Ne bouge plus'); continue;
      }
      plein = t + A.plein; prendre(false); pose(); // les cases restent vertes un instant, le temps de voir que c'est pris
    }
  }
  // La photo : gardée sur l'appareil, lue pendant que la personne passe à la carte suivante
  function prendre(main) {
    const src = grabFrame(true); if (!src || V.ask) return;
    const m = document.createElement('canvas'); m.width = 126; m.height = 176; m.getContext('2d').drawImage(src, src.width * 0.05, src.height * 0.04, src.width * 0.9, src.height * 0.92, 0, 0, 126, 176);
    const ph = { id: ++numPhoto, src, mini: m.toDataURL('image/jpeg', 0.8), suite: !main && vides < 3 };
    if (SS.cl) { ph.case = caseCourante(); SS.cl.force = null; }
    vides = 0; V.lastSig = sigFrame(); retenir(); FILE.push(ph); V.again = null; V.hint = 'C’est pris, carte suivante !';
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) { /* sans vibreur */ }
    const f = root.querySelector('#sc-flash'); if (f) { f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
    drawCam(); lireFile();
  }
  let enLecture = false;
  async function lireFile() {
    if (enLecture) return; enLecture = true;
    while (FILE.length) {
      const ph = FILE[0]; let ok = false;
      try {
        // Lecteur de texte encore en chargement : la photo attend (il est coupé au bout de 20 s s'il reste muet, voir startCam)
        for (let i = 0; i < 90 && !lecteurPret && !sansTexte && !ph.annule; i++) await wait(250);
        const cv = document.createElement('canvas'); cv.width = ph.src.width; cv.height = ph.src.height;
        const g = cv.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(ph.src, 0, 0);
        if (window.CallItPartageScans) CallItPartageScans.garder('ph' + ph.id, ph.src, 'album', 'album');
        ok = (await traiter(ph.src, cv, true, ph)).ok;
      } catch (e) { /* illisible : à vérifier */ }
      ph.src = null; if (ph.annule) continue; // la file a été vidée entre-temps
      FILE.shift(); if (!ok) { ph.cands = ph.cands || []; DOUTE.push(ph); }
      if (V.view === 'cam') drawCam();
      if (V.finir) verifier();
    }
    enLecture = false;
  }
  function videFile() { for (const p of [...FILE, ...DOUTE]) p.annule = true; FILE.length = DOUTE.length = 0; V.finir = false; }
  function demander(p) { DOUTE.splice(DOUTE.indexOf(p), 1); V.ask = { step: 'pick', cands: p.cands, text: p.text, ph: p }; V.hint = ''; drawCam(); }
  // « Terminer la session » : les photos à vérifier l'une après l'autre, puis la liste
  function verifier() {
    if (!V.finir || V.ask || V.view !== 'cam') return;
    if (DOUTE.length) { demander(DOUTE[0]); return; }
    if (FILE.length) { dit('Je finis de lire tes photos…'); return; }
    // Réglages « me demander » : la langue et l'état des cartes prises toutes seules, posés ici plutôt que pendant le scan
    for (const it of live()) {
      if (!it.neuf) continue; delete it.neuf;
      const c = BYKEY.get(it.key), lg = SS.askLang && c.langs.length > 1; V.askC = SS.askCond && (valOf(it) || 0) >= seuil(5);
      if (lg || V.askC) { V.ask = { id: it.id, step: lg ? 'lang' : 'cond' }; V.hint = ''; drawCam(); return; }
    }
    if (corrections.size) { dit('Je finis de lire tes photos…'); Promise.all([...corrections]).then(verifier); return; } // langues encore en lecture
    demandeLangue(); if (V.ask) return;
    V.finir = false; saveS(); stopCam(); V.view = 'fin'; draw(); window.scrollTo(0, 0);
  }
  /* ---------- Lecture rapide (13/12/2026 : « faudrait du 1 sec par photo ») ----------
     Mesuré sur 106 photos : dessin 0,1 s, code en bas à gauche 0,8 s, texte 1,1 s (jusqu'à 4,7 s), lus l'un après l'autre.
     Maintenant le texte démarre en même temps que le dessin, le code est lu par un 2e lecteur pendant ce temps, et la carte est
     ajoutée dès que le dessin (et le code s'il faut choisir l'édition) la désignent, avec la langue la plus probable (celle des
     cartes d'avant du classeur). Le texte, qui finit de se lire en arrière-plan, corrige ensuite la langue et la région
     (« Faiblesse », nom ou attaque lus). Sans région connue (1re carte d'une session), on attend le texte comme avant. */
  let ocrCodeP = null, lecture = null;
  const corrections = new Set();
  const getOcrCode = () => ocrCodeP || (ocrCodeP = (async () => {
    if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
    const base = new URL('vendor/ocr/', location.href).href;
    return Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: OCR_GZ });
  })().catch(e => { ocrCodeP = null; throw e; }));
  const besoinCode = im => !!(im && im.sure && (im.group.length > 1 || (typeof scanSoeurs === 'function' && scanSoeurs(im.group).length))) || gemVersions(im).length >= 2;
  /* Gem Pack chinoises en vrai (16/12/2026, 4 vraies photos en pochette, lumière basse) : toutes brillantes, les reflets
     éloignent le dessin de l'image officielle (36 à 60) et des cartes au hasard arrivent aussi près : le dessin n'est jamais
     sûr. Mais le Pokémon de la Gem Pack est presque toujours dans les plus proches : on lit alors le numéro (« 1201/07 »)
     parmi ses versions. Au plus 2 Pokémon (12 versions), ceux que le dessin voit à 16 près de la meilleure. */
  const gemV = c => !!(c && c.tot && /^\d{4}$/.test(String(c.num || '')));
  function gemVersions(im) {
    if (!im || im.sure || !im.list || !im.list.length) return [];
    const slot = c => c.set.id + ':' + String(c.num).slice(0, 2), slots = [];
    for (const x of im.list.slice(0, 12)) if (gemV(x.c) && x.d <= im.best + 16 && !slots.includes(slot(x.c))) slots.push(slot(x.c));
    const xs = []; for (const x of im.list) if (gemV(x.c) && slots.slice(0, 2).includes(slot(x.c)) && !xs.includes(x.c)) xs.push(x.c);
    return xs.length >= 2 && xs.length <= 12 ? xs : [];
  }
  function lireTexte(cv) { const p = lireBorne(cv); lecture = p; p.finally(() => { if (lecture === p) lecture = null; }); return p; }
  // La carte est-elle désignée sans le texte ? Dessin net (ou code lu) et région connue (ou carte d'une seule région)
  function pretSansTexte(im) {
    if (!im || !im.sure || !im.group || !im.group.length) return false;
    // carte bien repérée (pas un cadre « grille » essayé au hasard) et dessin net, ou code lu
    if (!im.code && !(im.how === 'carte' && im.best <= 36 && im.gap >= 20)) return false;
    if (SS.lang || regSession()) return true; // pas le dessin seul : sur le banc, il se trompe de région 3 fois sur 37
    return im.group.length === 1 && (!!im.code || !jumelles(im.group[0]).length);
  }
  // ph : photo prise toute seule (voir FILE), lue pendant que la personne passe à la carte suivante
  async function traiter(src, cv, fromPhoto, ph) {
    const libre = !sansTexte && ((fromPhoto && !ph) || lecteurPret);
    const pTexte = libre && !lecture ? lireTexte(cv) : null; // le texte démarre tout de suite si le lecteur est libre
    const t0 = performance.now(), tt = V.tt = {}, pas = k => { tt[k] = Math.round(performance.now() - t0); }; // durée de chaque étape, lue par outils/essai_scan_album.mjs
    let im = await drawing(src); pas('dessin');
    if (!fromPhoto && (!V.on || !isScan())) return { im, ok: false };
    // Le code imprimé n'est attendu que s'il faut choisir l'édition pour pouvoir ajouter ; sinon il est lu après l'ajout
    let codeApres = besoinCode(im);
    if (codeApres && !pretSansTexte(im)) { im = await codeBorne(src, im); pas('code'); codeApres = false; }
    if (pretSansTexte(im)) {
      const n = SS.items.length, ok = onText('', fromPhoto, im, ph); pas('ajout');
      const it = SS.items.length > n ? SS.items[SS.items.length - 1] : null;
      /* Le texte corrige la langue même si la carte a été ajoutée avant que le lecteur soit prêt (14/12/2026 : classeur
         italien noté tout en « Français », cartes passées pendant que le lecteur se chargeait jamais relues). */
      const texte = !sansTexte && !SS.lang;
      if (it && (texte || codeApres)) {
        it.prov = 1;
        const p = suite(it, texte ? pTexte || (libre ? lireTexte(cv) : apresLecteur(cv)) : null, cv, codeApres ? Object.assign(codeBorne(src, im), { group: im.group.slice() }) : null).catch(() => {}).finally(() => { corrections.delete(p); delete it.prov; demandeLangue(); });
        corrections.add(p);
      }
      demandeLangue();
      return { im, ok, rapide: true };
    }
    const incertaine = langueIncertaine(im);
    // Langue à lire mais lecteur pas encore prêt (premières secondes) : on attend un peu plutôt que de demander
    if (!fromPhoto && incertaine && !lecteurPret && !sansTexte) { V.hint = 'Je lis la carte…'; drawHint(); return { im, ok: false }; }
    if (!libre) { const ok = onText('', fromPhoto, im, ph); demandeLangue(); return { im, ok }; }
    // Même carte que l'image d'avant (la caméra la voit deux fois avant d'ajouter) : son texte déjà lu sert encore
    const cle = im && im.group ? im.group.map(c => c.key).join(',') : '', tc = V.texteVu;
    const text = tc && cle && tc.cle === cle && Date.now() - tc.at < 5000 ? tc.text : avecSigle(await lireLangue(cv, im, pTexte || lireTexte(cv)), cv);
    if (cle) V.texteVu = { cle, text, at: Date.now() };
    if (!fromPhoto && (!V.on || !isScan())) return { im, ok: false };
    im = await fortBorne(src, im, text);
    if (!fromPhoto && (!V.on || !isScan())) return { im, ok: false };
    const ok = onText(text, fromPhoto, im, ph); demandeLangue();
    return { im, text, ok };
  }
  // Le texte d'une carte déjà ajoutée : corrige sa langue et sa région (jumelle japonaise ↔ occidentale)
  async function suite(it, pTexte, cv, pCode) {
    // Le code imprimé lu après l'ajout (« M2a 070/193 ») : il désigne l'édition, sa région est sûre
    if (pCode) {
      /* Le numéro relu ne fait que confirmer le dessin (13/12/2026) : il choisit parmi les éditions au même dessin, ou une
         réimpression qui n'a pas d'image à elle (M2a, MC). Une carte qui a sa propre image, différente, n'est jamais prise sur
         un numéro mal lu (SV3 012 lue SV9s 180, autre image du même Pokémon par le même illustrateur). */
      const imc = await pCode, c2 = imc && imc.code && imc.group[0];
      const memeDessin = c2 && (pCode.group.includes(c2) || !(window.CallItEmpreinte && CallItEmpreinte.aImage && CallItEmpreinte.aImage(c2.key)));
      if (c2 && memeDessin && SS.items.includes(it)) { if (c2.key !== it.key) { it.key = c2.key; if (!c2.langs.includes(it.lang)) it.lang = langFor(c2, {}, ''); } it.reg = regDe(c2); if (imc.cadre && !it.main && !SS.lang) langCadre(it, imc.cadre); saveS(); }
    }
    if (!pTexte) { delete it.prov; saveS(); if (V.view === 'cam') drawCam(); return; }
    const text = avecSigle(await pTexte, cv);
    const c = BYKEY.get(it.key); if (!c) return;
    const xs = [c, ...jumelles(c)];
    // Rien d'occidental lu et la carte existe en japonais : le lecteur japonais relit (nom japonais lu → japonaise)
    let ja = '';
    if (!regLue(text, xs) && xs.some(x => regDe(x) === 'ja') && typeof getOcrJa === 'function') {
      const k = Math.min(1, 900 / cv.height), petit = document.createElement('canvas');
      petit.width = Math.round(cv.width * k); petit.height = Math.round(cv.height * k); petit.getContext('2d').drawImage(cv, 0, 0, petit.width, petit.height);
      ja = await borne((async () => { const w = await getOcrJa(); const { data } = await w.recognize(petit); return data.text || ''; })(), 6000, 'japonais', '', false);
    }
    corriger(it, text, ja);
  }
  function corriger(it, text, ja) {
    delete it.prov;
    if (it.main || it.cadre) { saveS(); return; } // langue choisie à la main dans la liste, ou écrite à côté du code du set : elle reste
    const avant = it.key + '/' + it.lang;
    if (!SS.items.includes(it) || !(text || ja)) { saveS(); return; }
    let c = BYKEY.get(it.key); if (!c) return;
    const sg = typeof sigCarte === 'function' && sigCarte(c);
    let r = regLue(text, [c, ...jumelles(c)]);
    // Japonaise : seulement si le lecteur japonais a lu le nom japonais de cette carte (des kana seuls ne prouvent rien)
    if (!r && ja && sg && regDe(c) !== 'ja') {
      if (nomJaLu(jumelles(c), ja)) r = 'ja';
    }
    if (r && r !== regDe(c)) {
      const tw = jumelles(c).filter(x => regDe(x) === r).sort((a, b) => estPromo(a) - estPromo(b))[0];
      if (tw) { it.key = tw.key; c = tw; }
    }
    if (r && regDe(c) === r) it.reg = r;
    const { l, sure } = langLue(c, matchScan(text), text);
    if (l && (sure || !it.lp)) it.lang = l; else if (!it.lp && !languesPossibles(c, text).includes(it.lang)) it.lang = langFor(c, {}, text);
    if (sure) it.lp = 1; else if (sigleLu(text)) it.sg = SIGLES[sigleLu(text)];
    saveS();
    if (V.view === 'cam') drawCam(); else if (V.view === 'fin' && avant !== it.key + '/' + it.lang) draw();
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* Sur certains téléphones le lecteur d'écriture ne répond jamais (appli Android, 06/12/2026) : chaque lecture a un
     temps limité ; s'il est dépassé, on continue au dessin seul pour le reste de la session. Relevé anonyme : scan-album/lent/… */
  let sansTexte = false, lecteurPret = false, lents = 0;
  function releve(quoi, etape) {
    try { if (window.goatcounter && goatcounter.count) goatcounter.count({ path: ('scan-album/' + quoi + '/' + etape).slice(0, 200), title: '', event: true }); } catch (e) { /* rien */ }
  }
  // Une lecture trop lente rend la main ; le texte n'est coupé pour la session qu'après 3 lectures trop lentes de suite
  // (avant le 07/12/2026, une seule suffisait : la langue n'était plus jamais lue sur un vrai téléphone).
  function borne(p, ms, etape, repli, compte = true) {
    let t = null;
    const trop = new Promise(ok => { t = setTimeout(() => { if (compte && ++lents >= 3) sansTexte = true; releve('lent', etape); ok(repli); }, ms); });
    return Promise.race([p.then(v => { if (compte) lents = 0; return v; }, () => repli), trop]).finally(() => clearTimeout(t));
  }
  const codeBorne = (src, im) => sansTexte ? Promise.resolve(im) : borne(parCode(src, im), 3000, 'code', im);
  /* Les lectures passent l'une après l'autre et le temps limité de chacune part de son tour (14/12/2026) : avant, quand on
     enchaînait vite les cartes, les relectures de langue attendaient derrière les autres, dépassaient les 5 s et coupaient le
     texte pour toute la session (cartes laissées dans la langue de l'appli). */
  let fileOcr = Promise.resolve();
  function lireBorne(cv) {
    if (sansTexte) return Promise.resolve('');
    const p = fileOcr.then(() => sansTexte ? '' : borne((async () => { const w = await getOcr(); const { data } = await w.recognize(cv); return data.text || ''; })(), 5000, 'texte', ''));
    fileOcr = p.catch(() => {});
    return p;
  }
  // Le texte d'une carte ajoutée pendant que le lecteur se charge : lu dès qu'il est prêt (rien s'il ne l'est jamais)
  const apresLecteur = cv => borne(getOcr().then(() => true), 25000, 'attente', false, false).then(ok => { if (!ok) return ''; lecteurPret = true; return lireBorne(cv); });
  /* Texte lu pour reconnaître la carte et sa langue : d'abord en lettres latines (attaques, « Faiblesse »…). Si rien n'y dit la
     langue et que le dessin existe en japonais, le lecteur japonais relit la carte : des kana lus → carte japonaise. */
  async function lireLangue(cv, im, pTexte) {
    const text = await (pTexte || lireBorne(cv));
    if (sansTexte || SS.lang || !im || !im.sure || typeof getOcrJa !== 'function') return text;
    const xs = editionsDessin(im);
    if (!xs.some(c => regDe(c) === 'ja') || regLue(text, xs)) return text;
    // en 900 px de haut : assez pour voir des kana, plus rapide (une lecture japonaise lente ne coupe pas le texte de la session)
    const k = Math.min(1, 900 / cv.height), petit = document.createElement('canvas');
    petit.width = Math.round(cv.width * k); petit.height = Math.round(cv.height * k); petit.getContext('2d').drawImage(cv, 0, 0, petit.width, petit.height);
    const ja = await borne((async () => { const w = await getOcrJa(); const { data } = await w.recognize(petit); return data.text || ''; })(), 6000, 'japonais', '', false);
    return text + '\n' + ja;
  }
  /* Même illustration dans plusieurs éditions (ou réimpressions sans image, M2a, MC…) : on lit seulement la petite zone du
     code (« M2a 070/193 ») ; une seule édition qui correspond → le dessin ne désigne plus qu'elle (30/11/2026). */
  async function parCode(src, im) {
    // Gem Pack chinoise : numéro lu dans son contour blanc, quel que soit le dessin (scanGem, 23/12/2026)
    if (im && typeof scanGem === 'function') {
      try {
        const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92)), c = blob && await scanGem(blob, im, getOcrCode);
        if (c) return { ...im, group: [c], list: [{ c, d: im.best }, ...(im.list || []).filter(x => x.c !== c)], sure: true, weak: false, gap: Math.max(im.gap || 0, 20), code: true };
      } catch (e) { /* suite ci-dessous */ }
    }
    /* Dessin faible (reflets d'une pochette) et set de la session connu : on cherche le numéro imprimé parmi toutes les cartes
       de ce set, en canal foncé. Fouinar Gem Pack « 0803/07 » (16/12/2026) : dessin trompé (une autre carte à 46), jamais
       proposé ; le numéro se lit bien en foncé. */
    const sid = codeProbable();
    if (sid && im && (!im.sure || im.best >= 40) && typeof scanCode === 'function') {
      const xs = CARDS.filter(c => c.set && c.set.id === sid);
      try {
        const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
        const c = blob && await scanCode(blob, xs, { fonce: true, worker: getOcrCode });
        if (c) return { ...im, group: [c], list: [{ c, d: im.best }, ...(im.list || []).filter(x => x.c !== c)], sure: true, weak: false, gap: 20, code: true };
      } catch (e) { /* suite ci-dessous */ }
    }
    const gem = gemVersions(im);
    if (gem.length && typeof scanCode === 'function') {
      try {
        const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
        const c = blob && await scanCode(blob, gem, { large: 1200, worker: getOcrCode });
        if (c) return { ...im, group: [c], list: [{ c, d: im.best }, ...im.list.filter(x => x.c !== c)], sure: true, weak: false, gap: 20, code: true };
      } catch (e) { /* on garde le dessin seul */ }
      return im;
    }
    if (!im || !im.sure || !im.group || typeof scanCode !== 'function') return im;
    let eds = [...im.group, ...(typeof scanSoeurs === 'function' ? scanSoeurs(im.group) : [])];
    // région de la session connue : ses éditions seulement (au-delà de 12 éditions, le code n'est pas lu)
    { const r = regSession(), xs = r ? eds.filter(c => regDe(c) === r) : eds; if (xs.length >= 2) eds = xs; }
    if (eds.length < 2) return im;
    try {
      const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
      const c = blob && await scanCode(blob, eds, { large: eds.some(c => c.tot && /^\d{4}$/.test(String(c.num || ''))) ? 1800 : 1200, worker: getOcrCode });
      if (c) return { ...im, group: [c], list: [{ c, d: im.best }, ...im.list.filter(x => x.c !== c)], gap: Math.max(im.gap, 20), code: true, cadre: langueCadre(c, blob) };
    } catch (e) { /* on garde le dessin seul */ }
    return im;
  }

  /* Le dessin hésite, mais le texte lu désigne quelques cartes par deux indices (nom, attaque rare, n° du Pokédex) : on lit
     leur numéro en bas de la carte (« 115/162 ») pour choisir. Metagross italienne dans une pochette de classeur (13/12/2026) :
     « Meteorpugno » et « 0376 » lus, quatre Metagross possibles, le numéro les départage. */
  async function parFort(src, im, text) {
    if (typeof scanCode !== 'function' || !text) return im;
    const mt = matchScan(text);
    /* Nom lu, dessin qui hésite (25/12/2026) : le numéro est cherché parmi les cartes de ce nom, même lu en partie */
    if (!mt.sure && mt.noms.length && im && !im.sure) {
      const m = fuseScan(mt, im);
      if (!m.sure && m.noms.length && m.results.length > 1) try {
        const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
        const r = await scanNumeroNom(blob, m.results, { worker: getOcrCode });
        if (r.c) return { how: 'code', list: [{ c: r.c, d: 0 }], group: [r.c], sure: true, best: 0, gap: 99, code: true };
        if (r.rang.size) im = Object.defineProperty({ ...im, bouts: r.rang }, '_q', { value: im._q, enumerable: false });
      } catch (e) { /* on garde le nom et le dessin */ }
      return im;
    }
    if (mt.sure || !mt.fort || mt.fort.length < 2 || mt.fort.length > 12) return im;
    if (typeof fuseScan === 'function' && fuseScan(mt, im).sure) return im;
    try {
      const blob = src instanceof Blob ? src : await new Promise(ok => src.toBlob(ok, 'image/jpeg', 0.92));
      const c = blob && await scanCode(blob, mt.fort, { large: 1200, souple: true, worker: getOcrCode });
      if (c) return { how: 'code', list: [{ c, d: 0 }], group: [c], sure: true, best: 0, gap: 99, code: true, cadre: langueCadre(c, blob) };
    } catch (e) { /* on garde le dessin */ }
    return im;
  }
  const fortBorne = (src, im, text) => sansTexte ? Promise.resolve(im) : borne(parFort(src, im, text), 6000, 'code', im);

  /* ---------- Une lecture → une carte ajoutée (ou un conseil) ---------- */
  // Mots imprimés sur toutes les cartes d'une langue (faiblesse, retraite…) : ils trahissent la langue même quand le nom
  // du Pokémon est identique (« Charmander » en anglais et en italien). Le texte est lu sans accents.
  const MARKS = { en: /\b(weakness|retreat)\b/, fr: /\b(faiblesse|retraite)\b/, de: /(schwache|ruckzug|riickzug)/, it: /\b(debolezza|ritirata)\b/, es: /\b(debilidad|retirada)\b/, pt: /\b(fraqueza|recuo)\b/ };
  function langFor(c, m, text) {
    const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
    if (SS.lang && langs.includes(SS.lang)) return SS.lang; // la langue choisie en haut de l'écran
    const ls = languesPossibles(c, text), ok = l => (ls.includes(l) ? l : '');
    return langPreuve(c, m, text) || ok(langSession(c)) || ok(langHabituelle(c)) || ok(prefLang(c)) || ls[0] || prefLang(c);
  }
  /* Rien de lu sur la carte : la langue de mes derniers scans d'album (celle que j'ai confirmée ou choisie), sinon celle de la
     plupart de mes cartes de cette région dans ma collection (3 au moins). Avant (14/12/2026), la langue de l'appli : un
     classeur italien scanné avec l'appli en français sortait tout en « Français ». */
  let habCol = null;
  function langHabituelle(c) {
    const reg = regDe(c), ok = l => l && c.langs.includes(l);
    let m = {}; try { m = JSON.parse(localStorage.getItem('scanLangues') || '{}') || {}; } catch (e) { /* rien */ }
    if (ok(m[reg])) return m[reg];
    if (!habCol || habCol.n !== collection.length) {
      const n = { ja: {}, en: {} };
      for (const x of collection) { const k = x.lang && BYKEY.get(x.key); if (k) { const r = n[regDe(k)]; r[x.lang] = (r[x.lang] || 0) + (+x.qty || 1); } }
      habCol = { n: collection.length, best: Object.fromEntries(Object.entries(n).map(([r, o]) => [r, Object.entries(o).sort((a, b) => b[1] - a[1])])) };
    }
    const b = (habCol.best[reg] || []).find(([l]) => ok(l));
    return b && b[1] >= 3 ? b[0] : '';
  }
  // À l'ajout dans la collection : la langue la plus fréquente des cartes lues ou choisies à la main, par région
  function retenirLangues(xs) {
    const n = {}; for (const it of xs) { const c = BYKEY.get(it.key); if (c && it.lp && it.lang) { const r = regDe(c); n[r] = n[r] || {}; n[r][it.lang] = (n[r][it.lang] || 0) + 1; } }
    if (!Object.keys(n).length) return;
    let m = {}; try { m = JSON.parse(localStorage.getItem('scanLangues') || '{}') || {}; } catch (e) { /* rien */ }
    for (const [r, o] of Object.entries(n)) m[r] = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
    try { localStorage.setItem('scanLangues', JSON.stringify(m)); } catch (e) { /* rien */ }
  }
  // Langue écrite à côté du code du set (« CRI FR ») : le reste du texte ne la change plus
  const langCadre = (it, l) => { if (SS.langs.length && !SS.langs.includes(l)) return; it.lang = l; it.lp = 1; it.cadre = 1; };
  // Langue lue sur la carte, '' si rien ne la dit
  /* HP, PV, KP ou PS à côté des points de vie (sigle-pv.js, idée du 26/12/2026). Il voyage avec le texte lu, sous la
     forme d'un signe que rien d'autre n'utilise : tout ce qui relit ce texte plus tard (langue, région) en profite. */
  const SIGLES = { HP: '\uE0A1', PV: '\uE0A2', KP: '\uE0A3', PS: '\uE0A4' };
  const sigleLu = text => Object.keys(SIGLES).find(k => String(text || '').includes(SIGLES[k])) || '';
  function avecSigle(text, cv) {
    if (!window.CallItSigle || !cv || !cv.width || SS.lang || sigleLu(text)) return text;
    try { const { sigle } = CallItSigle.lire(cv); return sigle ? (text || '') + '\n' + SIGLES[sigle] : text; } catch (e) { return text; }
  }
  // Les langues que cette carte peut avoir, d'après les langues cochées et ce sigle
  function languesPossibles(c, text) {
    const langs = permises(c); // celles cochées, s'il y en a
    return window.CallItSigle ? CallItSigle.possibles(langs, sigleLu(text), c.set.date) : langs;
  }
  const langPreuve = (c, m, text) => langLue(c, m, text).l;
  // La même, en disant si elle est sûre : un nom d'attaque commun à deux langues ne tranche pas (26/12/2026)
  function langLue(c, m, text) {
    const sure = l => ({ l, sure: true });
    const langs = languesPossibles(c, text);
    // « HP » seul : anglaise, ou sa jumelle japonaise au même dessin. Tant que rien d'autre n'est lu, on ne tranche pas.
    if (langs.length === 1) return { l: langs[0], sure: c.langs.length < 2 || sigleLu(text) !== 'HP' || regDe(c) === 'ja' || !jumelles(c).length || regLue(text, [c]) === 'en' };
    const t = norm(text || ''), seen = langs.filter(l => MARKS[l] && MARKS[l].test(t));
    // Les attaques et talents lus (« Annulla » → italien), puis les mots de toutes les cartes (« Faiblesse » → français)
    const atk = typeof langueAttaques === 'function' ? langueAttaques([c], text).filter(l => langs.includes(l)) : [];
    if (atk.length === 1) return sure(atk[0]);
    const phrase = typeof langueTexte === 'function' ? langueTexte(text) : '';
    if (atk.length > 1) { const both = atk.filter(l => seen.includes(l)); if (both.length === 1) return sure(both[0]); if (atk.includes(phrase)) return sure(phrase); const s = [langSession(c), langHabituelle(c), prefLang(c)].find(l => l && atk.includes(l)); return { l: s || atk[0], sure: false }; }
    if (seen.length === 1) return sure(seen[0]);
    // Le nom de la carte dans une seule langue (« Dracolosse » → français, « Sarahs Hilfe » → allemand, 13/12/2026)
    { const ls = nomLangue(c, t, langs); if (ls.length === 1) return sure(ls[0]); }
    // Mots du texte des attaques propres à une langue (« assegnate », « avversario » → italien), lus même collés
    { const ls = Object.keys(MOTS_LANGUE).filter(l => langs.includes(l) && (t.match(MOTS_LANGUE[l]) || []).length >= 2); if (ls.length === 1) return sure(ls[0]); }
    // Tournures des cartes Dresseur (« prendi », « una sola carta »), sans attaque ni faiblesse à lire
    if (langs.includes(phrase)) return sure(phrase);
    const read = (m && m.langs || []).filter(l => langs.includes(l));
    return { l: read.length && !read.includes(prefLang(c)) ? read[0] : '', sure: read.length === 1 };
  }
  // Langue des dernières cartes de la session que cette carte peut avoir (un classeur italien reste italien)
  function langSession(c) {
    for (let i = SS.items.length - 1; i >= Math.max(0, SS.items.length - 8); i--) { const x = SS.items[i]; if (x.lp && x.lang && c.langs.includes(x.lang)) return x.lang; }
    return '';
  }
  /* Langue lue sur la carte (ou choisie en haut) : lp, elle guide les cartes suivantes de la session (langSession).
     Sinon ld : la langue proposée n'est qu'une supposition (26/12/2026, deux cartes italiennes notées anglaises sans rien dire). */
  function noteLangue(it, c, m, text) {
    if (c.langs.length < 2) return;
    if (SS.lang || (text && langLue(c, m, text).sure)) it.lp = 1; else { it.ld = 1; const g = sigleLu(text); if (g) it.sg = SIGLES[g]; }
    saveS();
  }
  // La langue des dernières cartes, si elles sont toutes d'accord : un classeur d'une seule langue ne pose la question qu'une fois
  function langUnie(c) {
    const ls = new Set(SS.items.slice(-8).filter(x => x.lp && x.lang && c.langs.includes(x.lang)).map(x => x.lang));
    return ls.size === 1 ? [...ls][0] : '';
  }
  // Rien ne dit la langue d'une carte ajoutée, ni la carte ni ses voisines : « Quelle langue ? », la plus probable déjà choisie
  function demandeLangue() {
    if (V.ask || V.photos || V.err || V.view !== 'cam' || !isScan() || (AUTO && !V.finir)) return; // photo qui part seule : demandé à « Terminer la session » (verifier). Sans caméra, la fenêtre des questions n'existe pas : la langue se change dans la liste de fin
    for (const it of SS.items) {
      if (!it.ld || it.prov) continue; // prov : son texte est encore en lecture
      const c = BYKEY.get(it.key), u0 = c && langUnie(c), u = u0 && languesPossibles(c, it.sg).includes(u0) ? u0 : '';
      if (!c || it.lp || it.main || c.langs.length < 2) { delete it.ld; continue; }
      if (u) { it.lang = u; delete it.ld; continue; }
      V.ask = { id: it.id, step: 'lang' }; V.askC = false; V.hint = ''; saveS(); drawCam(); return;
    }
    saveS();
  }
  // Langues dont le nom propre de la carte (mot de 5 lettres au moins, absent du nom dans les autres langues) est lu
  function nomLangue(c, t, langs) {
    const n = c.n || {}, mots = l => norm(n[l] || '').split(/[^a-z0-9]+/).filter(w => w.length >= 5);
    const lus = new Set(t.split(/[^a-z0-9]+/));
    return langs.filter(l => mots(l).some(w => lus.has(w) && !langs.some(k => k !== l && mots(k).includes(w))));
  }
  // Reconnaissance par le dessin (empreinte.js) : null si elle n'est pas là ou coupée
  const drawing = src => src && window.CallItEmpreinte && CallItEmpreinte.on() ? CallItEmpreinte.match(src).catch(() => null) : Promise.resolve(null);
  // Cartes possibles quand on n'est pas sûr : celles au même dessin (réimpressions : même carte dans un autre set ou une autre
  // langue), sinon les plus proches, puis celles du texte. Seulement dans les langues que je collectionne (Réglages) ; les cartes
  // de la région de la carte d'abord (texte occidental lu : « Weakness », « Faiblesse »… sinon carte asiatique).
  // Région de la session : langue choisie, sinon celle des cartes déjà scannées, sinon celle de ma collection, sinon l'image la plus proche
  // Ordre des éditions au même dessin : celle que le dessin a vue de plus près, puis une édition normale avant une promo
  // (Kirlia M2a 070 plutôt que la promo M-P 067, 06/12/2026)
  const estPromo = c => /(^|-)P$|promo/i.test(String(c.set && c.set.id || '')) || /プロモ|promo/i.test(Object.values((c.set && c.set.name) || {}).join(' '));
  /* Sets de la session : un album est rangé par set. Une carte au même dessin dans plusieurs sets (M2a, M1S, MC…) a la même
     image partout : le dessin ne départage pas, mais le set des cartes déjà sûres de la session, si (09/12/2026 :
     « les M2a ne sont toujours pas reconnues »). Les 12 dernières cartes sûres comptent, les plus récentes d'abord. */
  function setsSession() {
    const m = new Map(), xs = SS.items.filter(it => it.reg).slice(-12);
    xs.forEach((it, i) => { const c = BYKEY.get(it.key); if (c && c.set) m.set(c.set.id, (m.get(c.set.id) || 0) + 1 + i / 100); });
    return m;
  }
  function ordreRegion(im) {
    const vu = im && im.list ? im.list.map(x => x.c) : [], rang = c => { const i = vu.indexOf(c); return i < 0 ? 999 : i; };
    const ss = setsSession(), poids = c => ss.get(c.set && c.set.id) || 0;
    /* Langue : dans la région japonaise, des sets n'existent qu'en chinois, thaï ou indonésien (SVD, SV3s…) avec le même dessin
       que la carte japonaise. L'édition dans la langue des cartes lues de la session d'abord, sinon la japonaise ou l'anglaise
       (les plus courantes), 13/12/2026. */
    const lg = c => { const l = langSession(c) || (regDe(c) === 'ja' ? 'ja' : 'en'); return c.langs.includes(l) ? 1 : 0; };
    /* Gem Pack chinois (15/12/2026) : même dessin que la carte japonaise d'origine et 5 versions brillantes entre elles. Quand le
       dessin voit l'une nettement plus près (8 au moins), elle passe avant la langue : sinon la japonaise SV7a 050 était
       toujours choisie pour la Gem Pack CBB5C 1702 vue à 2. */
    const d = new Map(); if (im && im.list) for (const x of im.list) if (!d.has(x.c)) d.set(x.c, x.d);
    const gem = c => !!(c && c.tot && /^\d{4}$/.test(String(c.num || '')));
    const pres = (a, b) => { if (!gem(a) && !gem(b)) return 0; const da = d.has(a) ? d.get(a) : 999, db = d.has(b) ? d.get(b) : 999; return Math.abs(da - db) >= 8 ? da - db : 0; };
    return (a, b) => poids(b) - poids(a) || pres(a, b) || lg(b) - lg(a) || rang(a) - rang(b) || estPromo(a) - estPromo(b);
  }
  /* Région (japonaise ou occidentale) de la session, seulement d'après des preuves : la langue choisie en haut de l'écran,
     les cartes de la session dont la région était sûre (texte ou code lu, carte choisie à la main, carte qui n'existe que
     dans une région), puis les langues des Réglages. Avant (07/12/2026), on prenait la majorité de ma collection puis des
     cartes de la session : une collection surtout française faisait passer les japonaises en françaises, et chaque erreur
     ajoutée confirmait les suivantes. Rien de sûr : '' (on demande alors laquelle c'est, une fois). */
  const regDe = c => c && c.set && c.set.reg === 'en' ? 'en' : 'ja';
  function regSession() {
    { const g = regChoisie(); if (g) return g; }
    // Langues cochées des deux régions (japonais et italien, 26/12/2026) : les cartes sont mélangées, celles d'avant ne disent rien
    // de la suivante. Région lue sur la carte ou au dessin ; sinon « À vérifier », plutôt qu'une carte italienne notée japonaise.
    if (SS.langs.length > 1) return '';
    const n = { ja: 0, en: 0 }; for (const it of SS.items) if (it.reg === 'ja' || it.reg === 'en') n[it.reg]++;
    if (n.ja !== n.en) return n.ja > n.en ? 'ja' : 'en';
    const p = typeof scanRegionPref === 'function' && scanRegionPref();
    return p && p.sur ? p.reg : '';
  }
  // sans limite de mot : le lecteur colle souvent les mots (« leJEnergie assegnatelalquesto »), d'où des mots de 6 lettres au moins
  const MOTS_OUEST = /(energy|energie|energia|rimischia|shuffle|damage|degats|schaden|opponent|adversaire|avversario|gegner|adversario|oponente|panchina|attached|assegnat|attachee|angelegt|infligge|inflige|attacco|attaque|attacke|ataque|questo|dieses|moneta|difensore|defending|coin flip|flip a coin|lancez une piece|pokemon defenseur|munze|verteidigende|moneda|defensor|pontos|puntos|voce|turno|banco|banca|habilidad|abilita|fahigkeit)/g;
  const MOTS_LANGUE = { it: /(assegnat|questo|avversario|panchina|infligge|attacco|rimischia|mazzo|moneta|difensore|esce testa)/g, fr: /(adversaire|attaque|degats|attachee|melange|cette carte)/g,
    en: /(opponent|damage|attached|shuffle|benched)/g, de: /(gegner|schaden|angelegt|attacke|dieses|mische|fahigkeit|deines)/g,
    es: /(puntos de|tus pokemon|rival|lanza una|moneda|este ataque|banca|descarta|habilidad(?!e))/g, pt: /(pontos de|voce|seus pokemon|deles|esse ataque|jogue uma|habilidade|banco|cara ou coroa)/g };
  /* Région lue sur la carte (13/12/2026, banc de 106 photos en 9 langues) : seulement des signes sûrs.
     Le lecteur japonais, passé sur une carte occidentale (pleine illustration surtout), « voit » 40 à 60 kana dans les reflets,
     autant que sur une vraie carte japonaise : quelques kana ne disent donc plus « japonaise ». Signes sûrs d'une carte
     occidentale : le nom d'une de ses éditions occidentales lu en lettres latines (« Sarahs Hilfe », « Knattatox »), deux mots
     courants du texte des attaques, un mot de toutes les cartes (« Faiblesse »), une de ses attaques. Pour une
     japonaise, seulement son nom lu en japonais (même 30 kana lus se voient sur des cartes allemandes) ; sinon '' et la session, le dessin ou une question décident. */
  function regLue(text, cs) {
    const t = String(text || ''), n = norm(t), sg = sigleLu(t);
    if (sg && sg !== 'HP') return 'en'; // PV, KP, PS : jamais sur une carte japonaise
    { const vus = new Set((n.match(MOTS_OUEST) || []).map(w => w.slice(0, 5))); if (vus.size >= 2) return 'en'; }
    if (WEST_WORDS.test(n)) return 'en';
    const occ = (cs || []).filter(c => c && c.set && c.set.reg === 'en');
    if (occ.length && nomOccLu(occ, n)) return 'en';
    if (occ.length && typeof langueAttaques === 'function' && langueAttaques(occ, t).some(l => !ASIA.has(l))) return 'en';
    return nomJaLu(cs, t) ? 'ja' : '';
  }
  /* Le nom japonais d'une des éditions lu (à un signe près s'il en a 5), signe sûr d'une japonaise, contrairement à quelques kana (26/12/2026 :
     Illumise japonaise au milieu d'un classeur italien, « イル ミー ゼ » lu, notée italienne d'après ses voisines). */
  function nomJaLu(cs, t) {
    if (typeof jaSkel !== 'function') return false;
    const plat = x => jaSkel(x || '').replace(/\s+/g, ''), lu = plat(t);
    return lu.length >= 3 && (cs || []).some(c => { const n = c && c.set && regDe(c) === 'ja' ? plat(c.n && c.n.ja) : ''; return n.length >= 3 && (lu.includes(n) || (n.length >= 5 && aUnePres(n, lu))); });
  }
  // Un mot trouvé dans un texte à un signe près (mal lu, oublié ou en trop)
  function aUnePres(mot, lu) {
    let d = new Array(lu.length + 1).fill(0);
    for (let i = 1; i <= mot.length; i++) { const e = [i]; for (let j = 1; j <= lu.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (mot[i - 1] === lu[j - 1] ? 0 : 1)); d = e; }
    return d.some(x => x <= 1);
  }
  // « HP » lu alors qu'aucune des cartes sûres de la session n'est dans une langue qui l'écrit
  function hpEtranger(text) {
    if (sigleLu(text) !== 'HP') return false;
    const ls = SS.items.slice(-8).filter(x => x.lp && x.lang).map(x => x.lang);
    return ls.length > 0 && !ls.some(l => l === 'en' || ASIA.has(l));
  }
  // Le nom d'une édition occidentale lu (un mot de 6 lettres au moins de son nom, dans une langue occidentale)
  function nomOccLu(cs, n) {
    const mots = new Set(n.split(/[^a-z0-9]+/).filter(w => w.length >= 6));
    if (!mots.size) return false;
    return cs.some(c => Object.entries(c.n || {}).some(([l, nm]) => !ASIA.has(l) && norm(nm).split(/[^a-z0-9]+/).some(w => w.length >= 6 && mots.has(w))));
  }
  /* Région d'après le dessin : les éditions japonaise et occidentale ont la même illustration mais pas le même texte autour.
     Sur le banc, quand l'une est plus proche de 6 au moins : la bonne région 34 fois, la mauvaise 3 fois. Signe faible : il ne
     passe qu'après ce qui est lu et la région de la session. */
  function regDessin(im) {
    if (!im || !im.list || !im.sure) return '';
    const g = new Set(im.group), best = {};
    for (const x of im.list) if (g.has(x.c)) { const r = regDe(x.c); if (!(best[r] <= x.d)) best[r] = x.d; }
    if (best.ja == null || best.en == null) return '';
    return best.ja <= best.en - 6 ? 'ja' : best.en <= best.ja - 6 ? 'en' : '';
  }
  // Éditions possibles d'après le dessin : celles qu'il désigne et la même carte dans l'autre région
  const editionsDessin = im => { if (!im || !im.group) return []; const xs = [...im.group]; for (const c of im.group) xs.push(...jumelles(c)); return [...new Set(xs)]; };
  /* Faut-il lire le texte pour connaître la langue ? Oui si la langue n'est pas choisie en haut de l'écran et que le dessin
     désigne une carte imprimée dans plusieurs langues (Limonde japonaise ou française, Dracaufeu anglais ou italien…). */
  function langueIncertaine(im) {
    if (SS.lang || !im || !im.sure) return false;
    const g = regChoisie(), xs = editionsDessin(im).filter(c => !g || regDe(c) === g);
    return new Set(xs.map(regDe)).size > 1 || xs.some(c => permises(c).length > 1);
  }
  // La même carte (même Pokémon, même illustrateur) existe-t-elle dans l'autre région ?
  const jumelles = c => typeof sigCarte !== 'function' || !c || !sigCarte(c) ? [] : CARDS.filter(x => x !== c && !x.x && x.set && regDe(x) !== regDe(c) && sigCarte(x) === sigCarte(c));
  function editionDe(cs, im, reg) {
    if (!cs.length) return null;
    // Éditions dans les deux régions et rien ne dit laquelle : pas de choix au hasard
    if (!reg && new Set(cs.map(regDe)).size > 1) return null;
    let xs = reg ? cs.filter(c => c.set && regDe(c) === reg) : cs.slice();
    /* Dessin sûr : seulement ses éditions (même image) et les réimpressions sans image à elles. Sinon le set de la session
       passait devant le dessin : une Salamèche SV3 012 notée Zacian SV9s 180, une autre carte du set de la carte d'avant
       (13/12/2026). */
    if (im && im.sure && im.group) {
      const vu = new Set(im.group), sg = new Set(im.group.map(c => typeof sigCarte === 'function' && sigCarte(c)).filter(Boolean));
      const aIm = k => window.CallItEmpreinte && CallItEmpreinte.aImage && CallItEmpreinte.aImage(k);
      const ys = xs.filter(c => vu.has(c) || (sg.has(sigCarte(c)) && !aIm(c.key)));
      if (ys.length) xs = ys;
    }
    // la plus proche du dessin d'abord (Kirlia M2a 070 plutôt que la promo M-P 067 au même dessin)
    xs.sort(ordreRegion(im));
    return xs[0] || cs[0];
  }
  /* Carte reconnue par le dessin dans la mauvaise région (Limonde française « Héros Transcendants » au lieu de la japonaise
     M2a 050, même illustration) : on prend la même carte (même Pokémon, même illustrateur) dans la région de la session,
     de préférence celle que le dessin a vue de près (06/12/2026). Rien n'est changé si le texte a désigné la carte. */
  function versRegion(c, im, mt, reg) {
    if (!c || !c.set || (mt && mt.sure) || (im && im.code) || typeof sigCarte !== 'function') return c;
    // Région inconnue : la carte reste telle quelle si elle n'existe que dans sa région, sinon null (on demandera laquelle)
    if (!reg) return jumelles(c).length ? null : c;
    // Bonne région et pas une promo : rien à changer. Une promo au même dessin qu'une carte de set : la carte de set,
    // sauf si le code imprimé (lu) a dit la promo.
    const sg = sigCarte(c); if (!sg) return c;
    let xs = CARDS.filter(x => x !== c && !x.x && x.set && x.set.reg === reg && sigCarte(x) === sg);
    if (c.set.reg === reg) {
      // Bonne région : on change seulement pour la même carte dans un set de la session (M2a plutôt que M1S), ou une promo
      // pour la carte de set
      const ss = setsSession();
      if (!estPromo(c) && ss.has(c.set.id)) return c;
      xs = xs.filter(x => !estPromo(x) && (estPromo(c) || ss.has(x.set.id)));
      // seulement une édition au même dessin (ou sans image à elle) : SV9s 180, autre image du même Pokémon par le même
      // illustrateur, n'est pas la SV3 012 photographiée (13/12/2026)
      const vu = new Set(im && im.group || []), aIm = k => window.CallItEmpreinte && CallItEmpreinte.aImage && CallItEmpreinte.aImage(k);
      xs = xs.filter(x => vu.has(x) || !aIm(x.key));
    }
    if (!xs.length) return c;
    xs.sort(ordreRegion(im));
    return xs[0];
  }
  function candidates(m, im, text) {
    // Un nom lu et un dessin qui hésite (ou qui montre un autre Pokémon) : seulement les cartes de ce nom, déjà rangées (nomJuge)
    const parNom = !!(m.noms && m.noms.length && m.results.length && (m.autreNom || !(im && im.sure)));
    let xs = [];
    if (!parNom && im && im.how === 'carte' && im.best <= CallItEmpreinte.SURE_MAX) xs = im.sure ? im.group.slice() : im.list.filter(x => x.d <= im.best + 4).map(x => x.c);
    // + les réimpressions au même dessin sans image (M2a, MC…), que le dessin seul ne voit pas (30/11/2026)
    if (typeof scanSoeurs === 'function') xs = [...xs, ...scanSoeurs(xs)];
    // Cartes désignées par deux indices lus (nom, attaque rare, n° du Pokédex) : devant celles d'un dessin qui hésite
    // (Metagross italienne en pochette, 13/12/2026 : six cartes au hasard proposées, la bonne absente)
    // Dessin flou (au-delà de 40) : les cartes d'une attaque rare lue passent aussi devant
    const flou = !im || (!im.sure && im.best > 40), atkLue = flou && m.atk ? m.results.filter(c => (m.atk.get(c) || 0) >= 3).slice(0, 4) : [];
    const fort = (m.fort || []).slice(0, 4);
    if (!parNom && !(im && im.sure)) xs = [...fort, ...atkLue, ...xs];
    xs = [...new Set([...xs, ...m.results.slice(0, parNom ? 6 : 4)])].filter(c => !c.x && (!c.langs.length || visibleLangs(c).length));
    // Région lue (regLue : signes sûrs seulement, 13/12/2026) ; attaque d'une carte occidentale lue (« Meteorpugno ») : occidentale
    const reg = regChoisie() || (regLue(text, xs) || ([...fort, ...atkLue].some(c => c.set && c.set.reg === 'en') ? 'en' : '') || regDessin(im));
    if (reg) xs.sort((a, b) => (b.set.reg === reg) - (a.set.reg === reg));
    // les sets de la session d'abord (album rangé par set)
    { const ss = setsSession(); if (ss.size) xs.sort((a, b) => (ss.get(b.set.id) || 0) - (ss.get(a.set.id) || 0)); }
    // numéro « 102/193 » lu : cette édition d'abord
    if (typeof scanNumLu === 'function') xs.sort((a, b) => scanNumLu(b, text) - scanNumLu(a, text));
    return xs.slice(0, 6);
  }
  // Une lecture, puis ce qu'on sait de la langue de la carte ajoutée (noteLangue)
  function onText(text, fromPhoto, im, ph) {
    if (ph && ph.annule) return false;
    const n = SS.items.length, ok = lue(text, fromPhoto, im, ph), it = SS.items[n];
    if (it && !it.cadre) { delete it.lp; noteLangue(it, BYKEY.get(it.key), text ? matchScan(text) : {}, text); }
    else if (!it && V.ask && V.ask.step === 'dup') V.ask.text = text; // un exemplaire de plus : sa langue aussi peut être à confirmer
    return ok;
  }
  function lue(text, fromPhoto, im, ph) {
    const mt = matchScan(text), m = typeof fuseScan === 'function' ? fuseScan(mt, im) : mt;
    // Dessin sûr mais même dessin dans plusieurs éditions (japonaise M2a et française Héros Transcendants…) sans code lu :
    // l'édition de la langue de la session plutôt que « Laquelle ? » (06/12/2026)
    // Région de cette carte : lue sur la carte, sinon celle de la session (seulement si elle est sûre)
    // « HP » au milieu d'un classeur italien : anglaise ou japonaise, mais pas comme ses voisines. Ni elles ni le dessin ne décident.
    const autre = !SS.lang && hpEtranger(text);
    const regS = regChoisie() || (SS.lang ? '' : regLue(text, [...editionsDessin(im), ...m.results.slice(0, 4)])) || (autre ? '' : regSession() || (SS.lang ? '' : regDessin(im)));
    // Avec des photos (personne pour répondre), à défaut de région sûre : la dernière région choisie, sinon le dessin le plus proche
    const pref = !regS && fromPhoto && !ph && typeof scanRegionPref === 'function' && scanRegionPref();
    const reg = regS || (pref && pref.reg) || (fromPhoto && !ph && im && im.list && im.list[0] ? regDe(im.list[0].c) : '');
    let deuxRegions = null;
    if (!(m.sure && m.results[0]) && im && im.sure && im.how === 'carte' && !m.autreNom) {
      const cs = candidates(m, im, text), ed = editionDe(cs, im, reg);
      if (ed) { m.sure = true; m.results = [ed, ...m.results.filter(x => x !== ed)]; } else if (cs.length > 1) deuxRegions = cs;
    }
    if (m.sure && m.results[0]) {
      const r = versRegion(m.results[0], im, mt, reg);
      if (!r) { deuxRegions = [m.results[0], ...jumelles(m.results[0])]; m.sure = false; }
      else if (r !== m.results[0]) m.results = [r, ...m.results.filter(x => x !== r)];
    }
    if (deuxRegions && ph) { ph.cands = [...new Set(deuxRegions)].slice(0, 6).map(x => x.key); ph.text = text; return false; }
    // Même dessin en japonais et en français (ou anglais…), et rien ne dit laquelle : on demande, une fois. La réponse fixe la
    // région de la session pour les cartes suivantes (07/12/2026 : Limonde, Bruyverne, Kirlia japonaises notées françaises).
    if (deuxRegions && !fromPhoto) {
      // vue deux fois de suite d'abord, comme un ajout par le dessin (un reflet peut tromper une fois)
      const k = deuxRegions[0].key; V.seen = V.seen && V.seen.key === k ? { key: k, n: V.seen.n + 1 } : { key: k, n: 1 };
      if (V.seen.n < 2) { V.hint = 'Ne bouge pas…'; drawHint(); return false; }
      V.seen = null; V.unsure = 0;
      retenir(); V.ask = { step: 'pick', cands: [...new Set(deuxRegions)].slice(0, 6).map(x => x.key), text }; V.hint = ''; drawCam(); return false;
    }
    const c = m.sure && m.results[0];
    // Carte reconnue par le dessin seul : il faut la voir deux fois de suite avant de l'ajouter (un reflet ou un bougé
    // peut ressembler une fois à une autre carte). Lue par le texte (numéro + nom) : ajoutée tout de suite, comme avant.
    // (le code imprimé lu, « M2a 070/193 », qui confirme le dessin vaut une 2e vue, 13/12/2026)
    if (c && !c.x && !fromPhoto && !mt.sure && !(im && im.code)) {
      const k = c.key; V.seen = V.seen && V.seen.key === k ? { key: k, n: V.seen.n + 1 } : { key: k, n: 1 };
      if (V.seen.n < 2) { V.hint = 'Ne bouge pas…'; drawHint(); return false; }
    }
    if (!c || c.x) {
      if (ph) { ph.cands = candidates(m, im, text).map(x => x.key); ph.text = text; return false; }
      if (fromPhoto) return false;
      const near = !!(im && im.how === 'carte' && im.best <= CallItEmpreinte.SURE_MAX + 10);
      // rien de lisible ni de dessin proche : la carte a sans doute été retirée
      if (!mt.results.length && !mt.nums.length && !near) { V.gone++; V.unsure = 0; }
      // Une carte est bien là, mais on hésite deux fois de suite : on demande laquelle c'est (ou son code et son numéro)
      if (near || mt.results.length) V.unsure = (V.unsure || 0) + 1;
      if (V.unsure >= 2) {
        V.unsure = 0; V.seen = null;
        retenir(); V.ask = { step: 'pick', cands: candidates(m, im, text).map(x => x.key), text }; V.hint = ''; drawCam(); return false;
      }
      // Le bilan des photos ajoutées reste lisible quelques secondes : la consigne de la caméra l'effaçait aussitôt
      if (near || mt.results.length || !(V.garde > Date.now())) { V.garde = 0; V.hint = near || mt.results.length ? 'Je regarde encore… garde la carte bien à plat.' : 'Place une carte dans le cadre, bien à plat.'; }
      drawHint(); return false;
    }
    V.unsure = 0; V.seen = null;
    const lastIt = SS.items[SS.items.length - 1];
    // La même carte reste devant la caméra : on ne la compte pas deux fois. Un bouton permet d'en ajouter un autre exemplaire.
    // Après deux lectures vides de suite (carte retirée, puis une autre posée), le même nom compte comme un nouvel exemplaire.
    if (!fromPhoto && lastIt && lastIt.key === c.key && V.gone < 2) {
      V.gone = 0; if (!V.again) V.again = { key: c.key, lang: lastIt.lang, sur: !!lastIt.reg };
      retenir(); V.hint = 'Carte suivante !'; drawHint(); return false;
    }
    // Région sûre : lue, celle de la session, carte désignée par son texte ou son code, ou carte d'une seule région
    const sur = !!(regS || mt.sure || (im && im.code) || !jumelles(c).length);
    const n = SS.items.length;
    const lc = !SS.lang && im && im.cadre && im.group[0] === c && (!SS.langs.length || SS.langs.includes(im.cadre)) ? im.cadre : '';
    // Deux photos de suite sans que la carte ait quitté le cadre : la même carte, pas un exemplaire de plus
    if (ph && ph.suite && lastIt && lastIt.key === c.key) { V.again = { key: c.key, lang: lastIt.lang, sur: !!lastIt.reg }; return true; }
    add(c, lc || langFor(c, m, text), false, sur, ph);
    if (lc && SS.items.length > n) { langCadre(SS.items[SS.items.length - 1], lc); saveS(); }
    // langue lue sur la carte (ou choisie en haut) : elle guide les cartes suivantes de la session (langSession)
    if (SS.items.length > n && (SS.lang || (text && langPreuve(c, m, text) && c.langs.length > 1))) SS.items[SS.items.length - 1].lp = 1;
    return true;
  }
  // Combien d'exemplaires de cette carte j'ai déjà : dans ma collection, et en comptant cette session
  const inCol = c => colDe(quiVu()).reduce((n, x) => n + (x.key === c.key ? (+x.qty || 1) : 0), 0);
  const owned = c => inCol(c) + SS.items.filter(x => x.key === c.key).length;
  // Langues proposées pour une carte de la liste : les siennes, puis celles de la même carte dans l'autre région
  // (une japonaise prise pour une française se corrige en choisissant « Japonais », 07/12/2026)
  const langsDe = c => c.langs.length ? c.langs : [regDe(c)];
  const jumelle = (c, l) => jumelles(c).filter(x => langsDe(x).includes(l)).sort((a, b) => estPromo(a) - estPromo(b))[0] || null;
  const langsListe = (c, lang) => { const xs = [...langsDe(c)]; if (!xs.includes(lang)) xs.push(lang); for (const x of jumelles(c)) for (const l of langsDe(x)) if (!xs.includes(l)) xs.push(l); return xs; };
  function add(c, lang, ok, sur, ph) {
    // ok : true = ajout confirmé (exemplaire de plus), 'main' = carte choisie à la main
    // Déjà là : on demande si c'est bien un exemplaire de plus (scan caméra ; avec des photos, la liste de fin le signale)
    if (ok !== true && !V.photos && !ph && owned(c)) { retenir(); V.ask = { step: 'dup', key: c.key, lang, sur }; V.hint = ''; drawCam(); return; }
    const it = { id: newId(), key: c.key, lang, cond: SS.cond, at: Date.now() };
    if (SS.cl) { if (ph && ph.case != null) it.case = ph.case; else { it.case = V.place != null ? V.place : caseCourante(); SS.cl.force = null; } }
    if (sur) it.reg = regDe(c); // région sûre : elle guide les cartes suivantes de la session
    if (ok === 'main') try { localStorage.setItem('scanRegion', regDe(c)); } catch (e) {} // choisie à la main : retenue pour les photos
    SS.items.push(it); saveS();
    if (ph && ph.id && window.CallItPartageScans) CallItPartageScans.renommer('ph' + ph.id, it.id);
    if (ph && ok !== 'main') { ph.it = it.id; it.neuf = 1; V.again = null; drawCam(); return; } // la personne montre déjà la carte suivante : ni question ni prix par-dessus
    if (!V.photos && !ph) retenir(); // cette carte ne sera plus relue tant qu'elle reste dans le cadre
    // Réglage « me demander » : la langue puis l'état de cette carte, avant de passer à la suivante (scan caméra seulement)
    // L'état n'est demandé que pour les cartes à 5 € ou plus (cote Near Mint) : en dessous, il ne change presque rien au total
    const askC = SS.askCond && (valOf(it) || 0) >= seuil(5);
    V.askC = askC;
    if (!V.photos && (SS.askLang || askC)) V.ask = { id: it.id, step: SS.askLang && (c.langs.length > 1) ? 'lang' : askC ? 'cond' : null };
    if (V.ask && !V.ask.step) V.ask = null;
    V.again = null; V.gone = 0; V.hint = V.ask ? '' : 'Carte suivante !';
    const v = valOf(it);
    V.pop = { name: cardName(c), v }; V.popT = Date.now();
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    drawCam();
  }
  // Carte choisie dans « Laquelle est-ce ? » ou par son code : sa langue peut rester à confirmer
  function ajoutMain(c, t, ph) {
    const n = SS.items.length; add(c, langFor(c, { langs: [] }, t), 'main', true, ph);
    if (SS.items.length > n) { noteLangue(SS.items[SS.items.length - 1], c, { langs: [] }, t); demandeLangue(); }
  }
  function answer(field, value) {
    const it = V.ask && SS.items.find(x => x.id === V.ask.id); if (!it) { V.ask = null; drawCam(); return; }
    if (field === 'lang') { const c = BYKEY.get(it.key), j = c && !langsDe(c).includes(value) && jumelle(c, value); if (j) { it.key = j.key; it.reg = regDe(j); } } // même carte, édition de l'autre région
    if (field) it[field] = value;
    if (V.ask.step === 'lang') { it.lp = 1; delete it.ld; } // choisie, ou gardée : dans les deux cas confirmée
    saveS();
    V.ask = V.ask.step === 'lang' && V.askC ? { id: it.id, step: 'cond' } : null;
    if (!V.ask) { V.again = null; V.gone = 0; V.hint = 'Carte suivante !'; }
    drawCam(); demandeLangue();
  }

  /* Une photo par page (page-classeur.js, 26/12/2026) : une carte de la page, lue par lirePhoto, prend la case demandée. Mêmes règles que
     la caméra (vue deux fois), mais les questions sont rendues au lieu d'être posées : { it : carte ajoutée, cands : possibles }. */
  function caseLue(im, text, place) {
    const n = SS.items.length;
    Object.assign(V, { photos: 1, place, ask: null, seen: null, unsure: 0, gone: 2, again: null });
    try { for (let i = 0; i < 2 && SS.items.length === n && !V.ask; i++) onText(text, false, im); }
    finally { V.photos = 0; V.place = null; V.pop = null; }
    const a = V.ask; V.ask = null;
    return { it: SS.items[n] || null, cands: a && a.step === 'pick' ? a.cands : [] };
  }
  // Carte choisie à la main pour une case de la page
  function caseChoisie(c, text, place) {
    const n = SS.items.length; Object.assign(V, { photos: 1, place });
    try { ajoutMain(c, text || ''); } finally { V.photos = 0; V.place = null; V.pop = null; V.ask = null; }
    return SS.items[n] || null;
  }
  // La langue d'une carte de la page, d'après ses voisines ; true s'il faut la demander
  function langueADemander(it) {
    const c = BYKEY.get(it.key); if (!c || it.lp || it.main || !it.ld || permises(c).length < 2) { delete it.ld; return false; }
    const u = langUnie(c); if (u && languesPossibles(c, it.sg).includes(u)) { it.lang = u; delete it.ld; return false; }
    return true;
  }
  const langueDite = (it, l) => { V.ask = { id: it.id, step: 'lang' }; V.askC = false; answer(l ? 'lang' : '', l); V.ask = null; };
  const enPages = () => !!(SS.cl && SS.cl.page && window.CallItPages);
  const vueScan = () => (enPages() ? 'page' : 'cam');

  // Sans caméra, ou en plus : plusieurs photos d'un coup, lues l'une après l'autre
  // Une photo → { im : ce que le dessin a vu, text : le texte lu } (aussi utilisé par le banc d'essai outils/essai_scan_album.mjs)
  // Une photo lue jusqu'au bout, sans rien ajouter (banc d'essai) : dessin, code et texte lus en même temps
  async function lirePhoto(f) {
    const t = { t0: performance.now() }, pas = k => { t[k] = Math.round(performance.now() - t.t0); };
    const cvP = prepImage(f), pTexte = sansTexte ? Promise.resolve('') : cvP.then(cv => lireBorne(cv));
    let im = await drawing(f); pas('dessin');
    if (besoinCode(im)) { im = await codeBorne(f, im); pas('code'); }
    const text = avecSigle(sansTexte ? '' : await lireLangue(await cvP, im, pTexte), await cvP); pas('texte');
    im = await fortBorne(f, im, text); pas('fort'); delete t.t0;
    return { im, text, t };
  }
  async function fromPhotos(files) {
    files = [...files].filter(f => /^image\//.test(f.type || 'image/'));
    if (!files.length) return;
    let ok = 0, ko = 0; V.photos = files.length; drawHint();
    for (const f of files) {
      try {
        const avant = new Set(SS.items);
        const r = await traiter(f, await prepImage(f), true);
        const it = r.ok && SS.items.find(x => !avant.has(x)); if (it && window.CallItPartageScans) CallItPartageScans.garder(it.id, f, 'album', 'album');
        if (r.ok) ok++; else ko++;
      } catch (e) { ko++; }
      V.photos--; drawHint();
    }
    await Promise.all([...corrections]); // les langues encore en lecture
    V.photos = 0; demandeLangue();
    V.hint = ko ? (ok ? F('{0} reconnues, {1} à chercher à la main (photo floue ou numéro caché).', ok, ko) : 'Aucune carte reconnue : cadre la carte bien à plat, avec le numéro en bas net et lisible.') : '';
    V.garde = ko ? Date.now() + 8000 : 0;
    if (V.view === 'cam') drawCam(); else draw();
  }


  /* ---------- L'état d'une carte : définitions, comment vérifier, exemples (page #/etats) ---------- */
  // Pour chaque état : la carte décrite point par point, et ce que ça change pour une gradation (ordres de grandeur, pas une promesse).
  // Le résumé (sum) reprend les définitions de l'outil de vente (vendre.js). Part de la cote Near Mint : OWN_COND_K (app/ma-collection.js).
  const COND_GUIDE = {
    MT: { sum: 'Parfaite, comme sortie du booster : aucun défaut, même de près.',
      pts: [['Coins', 'Parfaitement pointus, les quatre.'], ['Bords', 'Aucun point blanc, ni à l’avant ni à l’arrière.'], ['Surface', 'Aucune rayure, même en inclinant la carte sous la lampe.'], ['Plis', 'Aucun.']],
      grade: 'Candidate à un 10 si le centrage est bon aussi. À faire grader seulement si la carte vaut cher ou est très rare.' },
    NM: { sum: 'Presque parfaite : au plus un ou deux défauts minuscules, comme un petit point blanc sur un bord.',
      pts: [['Coins', 'Pointus. Au plus un coin à peine touché.'], ['Bords', 'Un ou deux points blancs minuscules au maximum, souvent au dos.'], ['Surface', 'Rien à l’œil nu. Au plus une rayure très fine en inclinant.'], ['Plis', 'Aucun, rien de froissé.']],
      grade: 'Le 10 est possible si elle est parfaite : dès qu’il y a un point blanc, il devient rare. À faire grader seulement si la carte vaut cher ou est très rare.' },
    EX: { sum: 'Petits défauts visibles : bords ou coins un peu blanchis, légères rayures. Aucun pli.',
      pts: [['Coins', 'Un ou plusieurs coins un peu blanchis ou émoussés.'], ['Bords', 'Plusieurs points blancs, visibles sans chercher.'], ['Surface', 'Quelques rayures légères qui se voient en inclinant.'], ['Plis', 'Aucun.']],
      grade: 'Grader coûte au moins 35 à 40 € : seulement pour une carte très chère ou très rare.' },
    GD: { sum: 'Usure nette : coins et bords blanchis, rayures sur la surface. Aucun pli.',
      pts: [['Coins', 'Blanchis et un peu arrondis.'], ['Bords', 'Des points blancs sur presque tout le tour.'], ['Surface', 'Rayures visibles à l’œil nu, la carte brille moins.'], ['Plis', 'Aucun.']],
      grade: 'Pas rentable, sauf pour une carte très chère ou très rare.' },
    LP: { sum: 'Bien jouée : forte usure, petit pli ou marque possibles.',
      pts: [['Coins', 'Usés, parfois un peu abîmés.'], ['Bords', 'Usure tout le tour, petites éraflures.'], ['Surface', 'Rayures et petites marques.'], ['Plis', 'Un petit pli ou une petite marque possible.']],
      grade: 'À ne pas faire grader, sauf pour une carte très chère ou très rare, comme une ancienne carte recherchée.' },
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
    Coins: '<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M5 8V6a2.5 2.5 0 0 1 2.5-2.5h2"/><path d="M14.5 3.5h2A2.5 2.5 0 0 1 19 6v2"/><path d="M19 16v2a2.5 2.5 0 0 1-2.5 2.5h-2"/><path d="M9.5 20.5h-2A2.5 2.5 0 0 1 5 18v-2"/>',
    Bords: '<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M7.8 3.5h8.4"/><path d="M19 6.5v11"/><path d="M16.2 20.5H7.8"/><path d="M5 17.5v-11"/>',
    Surface: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8 15l4-6M11 16l3-4.5"/>',
    Plis: '<path d="M5 4h14v16H5z"/><path d="M5 13l14-5"/>'
  };
  const ptIcon = k => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PT_ICON[k] || ''}</svg>`;
  // Verdict de gradation en deux mots, et sa couleur (ok : vert, bof : ambre, non : gris)
  // Dégradé du meilleur état (vert) au pire (rouge)
  const COND_COL = { MT: '#0a7a44', NM: '#368439', EX: '#8aa833', GD: '#c99a12', LP: '#d9761f', PL: '#cc4b2e', PO: '#a8261d' };
  // Texte posé sur la couleur de l'état : blanc sur les teintes foncées, noir sur les claires (contraste 4,5:1 au moins)
  const COND_TXT = { EX: '#16161a', GD: '#16161a', LP: '#16161a' };
  const VERDICT = { MT: 'ok', NM: 'ok', EX: 'bof', GD: 'bof', LP: 'non', PL: 'non', PO: 'non' }; // couleur du bloc « Gradation »
  function guideHtml() {
    const g = COND_GUIDE[GSEL], pct = pctNM(GSEL), vc = VERDICT[GSEL];
    return `<div class="sc-gbar" role="tablist">${CONDS.map(([k, n]) => `<button class="sc-gtab ${k === GSEL ? 'on' : ''}" style="--c:${COND_COL[k]};--t:${COND_TXT[k] || '#fff'}" role="tab" aria-selected="${k === GSEL}" aria-label="${esc(n)}" title="${esc(n)}" data-sc="gsel" data-v="${k}">${k}</button>`).join('')}</div>
    <div class="sc-gcard">
      <div class="sc-ghead"><div class="sc-gname"><i style="--c:${COND_COL[GSEL]};--t:${COND_TXT[GSEL] || '#fff'}">${GSEL}</i><b>${esc(condName(GSEL))}</b></div><span>${esc(tr(g.sum))}</span></div>
      <div class="sc-gval"><div class="between small"><span>${esc(tr('Valeur'))}</span><b>${pct >= 100 ? esc(tr('La cote de référence')) : F('≈ {0} % de la cote {1}', pct, etatH('NM', true))}</b></div><div class="sc-meter"><span style="width:${pct}%;background:${COND_COL[GSEL]}"></span></div></div>
      <div class="sc-gpts">${g.pts.map(([t, d]) => `<div class="sc-gpt"><div class="sc-gpt-h">${ptIcon(t)}<b>${esc(tr(t))}</b></div><span>${esc(tr(d))}</span></div>`).join('')}</div>
      <div class="sc-gverdict ${vc}"><div class="sc-gverdict-h"><span class="small">${esc(tr('Gradation'))}</span><b>${esc(psaDe(GSEL))}</b></div><span>${esc(tr(g.grade))}</span></div>
    </div>
    <div class="sc-ghow"><b>${esc(tr('Pour vérifier'))}</b><span>${esc(tr('Pose la carte sous une lampe, l’avant puis l’arrière, et incline-la doucement : les rayures et les plis apparaissent dans le reflet.'))}</span><span>${esc(tr('En cas de doute entre deux états, choisis le moins bon.'))}</span><span>${esc(tr('Le centrage ne compte pas dans l’état sur Cardmarket, mais il compte beaucoup pour une gradation.'))} <a href="#/centrage">${esc(tr('Mesurer le centrage'))}</a></span></div>`;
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
    // Fenêtre au milieu de l'écran (ordinateur) : son haut ne bouge plus quand un état a un texte plus court, la rangée MT…PO reste sous la souris (25/12/2026)
    if (matchMedia('(min-width: 700px)').matches) { d.style.marginTop = d.offsetTop + 'px'; d.style.marginBottom = 'auto'; }
  }

  /* ---------- Affichage ---------- */
  const X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const fmt = v => (v == null ? tr('cote indisponible') : ownMoney(v));
  const photoInput = (label, cls = 'btn small') => `<label class="${cls}">${esc(tr(label))}<input type="file" accept="image/*" multiple class="sr" id="sc-photos"></label>`;
  const langSel = () => `<label class="field">${esc(tr('Langue des cartes'))}<select id="sc-lang">${[['', tr('Automatique')], ...LANGS.map(x => [x[0], tr(x[1])])].map(([k, n]) => `<option value="${k}" ${k === (SS.lang || '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  // Plusieurs langues à cocher (son neveu : chinois, japonais et italien dans le même classeur) ; rien de coché = automatique
  const langChoix = () => `<div class="stack" style="gap:8px"><div class="between"><b id="sc-lt">${esc(tr('Langues des cartes'))}</b><span class="small sc-lauto">${esc(SS.langs.length ? '' : tr('Automatique'))}</span></div><div class="sc-langs" role="group" aria-labelledby="sc-lt">${LANGS.map(([l, n]) => `<button type="button" data-sc="lg" data-v="${l}" aria-pressed="${SS.langs.includes(l)}">${langFlag(l)}${esc(tr(n))}</button>`).join('')}</div></div>`;
  const condSel = () => `<label class="field">${esc(tr('État de toutes les cartes'))}<select id="sc-cond">${CONDS.map(([k, n]) => `<option value="${k}" ${k === SS.cond ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const guideLink = () => `<button class="linkbtn small" data-sc="guide">${esc(tr('Comment estimer l’état ?'))}</button>`;

  function totalHtml() {
    const n = live().length;
    return `<span class="small">${esc(tr('Total de la session'))}</span><b class="num sc-sum">${ownMoney(total())}</b><span class="small">${esc(nCards(n))}</span>`;
  }
  /* Haut de la caméra (28/12/2026 : « pas très harmonieux ») : les réglages en images à côté du titre (drapeaux des
     langues ou globe, sigle de l'état), qui s'ouvrent au toucher ; dessous une ligne, le total à gauche et le nombre à droite. */
  const totalCam = () => `<b class="num sc-sum">${ownMoney(total())}</b><span class="small">${esc(nCards(live().length))}</span>`;
  const GLOBE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>';
  function reglagesHtml(geste = 'data-sc="setup"') {
    const ls = SS.langs.length ? SS.langs : SS.lang ? [SS.lang] : [], nom = ls.length ? ls.map(langName).join(', ') : tr('Langue automatique');
    return `<button class="sc-regl" ${geste} title="${esc(nom + ' · ' + condName(SS.cond))}" aria-label="${esc(tr('Réglages du scan') + ' : ' + nom + ', ' + condName(SS.cond))}">${ls.length ? `<span class="sc-dr">${ls.slice(0, ls.length > 2 ? 1 : 2).map(l => langFlag(l) || esc(langName(l))).join('')}${ls.length > 2 ? `<b>+${ls.length - 1}</b>` : ''}</span>` : GLOBE}<i style="--c:${COND_COL[SS.cond]};--t:${COND_TXT[SS.cond] || '#fff'}">${SS.cond}</i></button>`;
  }
  const meta = it => `${langueH(it.lang)} ${etatH(it.cond || SS.cond, true)}`;
  // Photos prises, pas encore reconnues : elles attendent en haut de la liste
  const phHtml = p => `<div class="sc-mini"><span class="thumb"><img src="${p.mini}" alt=""></span><span class="mid"><b>${esc(tr(p.cands ? 'À vérifier' : 'Lecture…'))}</b></span>${p.cands ? `<button class="btn small" data-sc="doute" data-v="${p.id}">${esc(tr('Choisir'))}</button>` : '<i class="sc-tourne" aria-hidden="true"></i>'}</div>`;
  function stripHtml() {
    const att = [...FILE, ...DOUTE].sort((a, b) => b.id - a.id).map(phHtml).join('');
    const xs = live().slice(-6).reverse();
    if (att) return att + xs.map(miniHtml).join('');
    if (!xs.length) return `<div class="small sc-empty">${esc(tr('Les cartes reconnues s’afficheront ici.'))}</div>`;
    return xs.map(miniHtml).join('');
  }
  function miniHtml(it) {
    const c = BYKEY.get(it.key), v = valOf(it); return `<div class="sc-mini"><span class="thumb">${cimg(c, { lang: it.lang })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))} · ${meta(it)}</span></span><b class="num">${fmt(v)}</b></div>`;
  }
  function hintHtml() {
    if (V.photos) return `<span>${esc(F('Lecture des photos… encore {0}', V.photos))}</span>`;
    const again = V.gone < 2 && V.again && BYKEY.get(V.again.key);
    return `${V.hint ? `<span>${esc(tr(V.hint))}</span>` : ''}${again ? `<button class="btn small" data-sc="again">${esc(F('+1 {0} (un autre exemplaire)', cardName(again)))}</button>` : ''}`;
  }
  // La question posée sur la caméra : la langue, puis l'état, de la carte qui vient d'être reconnue
  function askHtml() {
    if (V.ask && V.ask.step === 'dup') {
      const c = BYKEY.get(V.ask.key); if (!c) return '';
      const n = owned(c);
      return `<div class="between"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${numScan(c)}</span></div><div class="small">${esc(n > 1 ? F('Tu as déjà {0} exemplaires de cette carte.', n) : tr('Tu as déjà cette carte.'))} ${esc(tr('C’est un exemplaire de plus ?'))}</div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small primary" data-sc="dupyes">${esc(tr('Oui, l’ajouter'))}</button><button class="btn small" data-sc="dupno">${esc(tr('Non, carte suivante'))}</button></div>`;
    }
    if (V.ask && V.ask.step === 'pick') {
      const cs = V.ask.cands.map(k => BYKEY.get(k)).filter(Boolean);
      const list = cs.map(c => `<button class="sc-cand" data-sc="pickc" data-v="${esc(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))}</span><span>${numScan(c)}</span></span></button>`).join('');
      return `${V.ask.ph ? `<img class="sc-vue" src="${V.ask.ph.mini}" alt="${esc(tr('Ta photo'))}">` : ''}<div class="small"><b>${esc(tr(cs.length ? 'Je ne suis pas sûr. Laquelle est-ce ?' : 'Je ne reconnais pas cette carte.'))}</b></div>${list ? `<div class="sc-cands">${list}</div>` : ''}<form class="sc-code" data-sc-form="code"><div class="small">${esc(tr(cs.length ? 'Pas dedans ? Recopie le bas gauche de la carte :' : 'Recopie le bas gauche de la carte :'))}</div><div class="sc-code-row"><label class="sc-code-f"><span>${esc(tr('Code'))}</span><input id="sc-code" class="input" value="${esc(V.ask.code != null ? V.ask.code : codeCase())}" placeholder="${esc(tr('ex. :'))} M2a" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><label class="sc-code-f"><span>${esc(tr('Numéro'))}</span><input id="sc-num" class="input" value="${esc(V.ask.num || '')}" placeholder="${esc(tr('ex. :'))} ${esc(numExemple())}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn small primary" type="submit">${esc(tr('Ajouter'))}</button></div>${V.ask.err ? `<div class="small sc-err">${esc(tr(V.ask.err))}</div>` : ''}</form><div class="row"><button class="linkbtn small" data-sc="pickno">${esc(tr('Passer cette carte'))}</button></div>`;
    }
    const it = V.ask && SS.items.find(x => x.id === V.ask.id), c = it && BYKEY.get(it.key);
    if (!c) return '';
    const v = valOf(it);
    const head = `<div class="between"><b>${esc(cardName(c))}</b><b class="num">${fmt(v)}</b></div>`;
    if (V.ask.step === 'lang') return `${head}<div class="small">${esc(tr('Quelle langue ?'))}</div><div class="sc-chips">${[...[...c.langs].sort((a, b) => SS.langs.includes(b) - SS.langs.includes(a)), ...(it.ld && it.sg === SIGLES.HP && !c.langs.includes('ja') && jumelle(c, 'ja') ? ['ja'] : [])].map(l => `<button class="chip ${l === it.lang ? 'on' : ''}" data-sc="setlang" data-v="${l}">${esc(langName(l))}</button>`).join('')}</div><div class="row" style="gap:10px"><button class="linkbtn small" data-sc="skip">${esc(F('Garder : {0}', langName(it.lang)))}</button></div>`;
    const cur = it.cond || SS.cond;
    return `${head}<div class="small">${esc(tr('Quel état ?'))}</div><div class="sc-chips">${CONDS.map(([k, n]) => `<button class="chip ${k === cur ? 'on' : ''}" data-sc="setcond" data-v="${k}">${condDot(k)}${esc(n)}</button>`).join('')}</div><div class="small sc-def">${esc(tr(COND_GUIDE[cur].sum))}</div><div class="row" style="gap:10px;flex-wrap:wrap"><button class="linkbtn small" data-sc="skip">${esc(F('Garder : {0}', condName(cur)))}</button>${guideLink()}</div>`;
  }
  function camBody() {
    if (V.err) {
      const msg = V.err === 'refus' ? 'La caméra est bloquée pour CallIt!. Autorise-la dans les réglages du navigateur, ou scanne tes cartes avec des photos.' : 'Pas de caméra disponible ici. Tu peux scanner tes cartes avec des photos : choisis-en plusieurs d’un coup.';
      return `<div class="panel stack sc-nocam" style="gap:10px"><div>${esc(tr(msg))}</div><div class="row" style="gap:8px;flex-wrap:wrap">${photoInput('Choisir des photos', 'btn primary')}${V.err === 'refus' ? `<button class="btn small" data-sc="retry">${esc(tr('Réessayer la caméra'))}</button>` : ''}</div></div>`;
    }
    return `<div class="sc-cam"><video id="sc-video" playsinline muted autoplay></video><div class="sc-frame${AUTO ? ' auto' : ''}" aria-hidden="true"></div>${AUTO ? etapesHtml() + '<div class="sc-flash" id="sc-flash"></div>' : ''}<div class="sc-pop" id="sc-pop" aria-live="polite"></div><div class="sc-ask" id="sc-ask" role="dialog" aria-live="polite"></div></div>`;
  }
  // En-tête commun : flèche retour à gauche, titre juste à droite (modèle d'écran du 27/11/2026)
  const topBar = (title, plus = '') => `<div class="top"><button class="iconbtn" data-sc="close" data-back aria-label="${esc(tr('Retour'))}">${icon('back')}</button><h1 class="title">${esc(tr(title))}</h1>${plus}</div>`;
  function viewSetup() {
    const n = live().length;
    const tog = (id, on, label) => `<label class="sc-tog"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span><b>${esc(tr(label))}</b></span></label>`;
    return `<div class="sc">
      ${topBar(SS.cl ? sansTr(F('Scanner « {0} »', SS.cl.nom)) : SS.pourLive ? 'Scanner les cartes du live' : 'Ajouter des cartes')}
      <div class="pad stack" style="gap:12px">
        <div class="panel stack" style="gap:12px">
          <h2 class="h2" style="margin:0">${esc(tr('Réglages du scan'))}</h2>
          ${AUTO ? langChoix() : ''}<div class="row sc-defs">${AUTO ? '' : langSel()}${condSel()}</div>
          ${enPages() ? '' : `${tog('sc-asklang', SS.askLang, 'Me demander la langue de chaque carte')}
          ${tog('sc-askcond', SS.askCond, F('Me demander l’état des cartes à {0} ou plus', seuilTxt(5)))}`}
          <button class="btn small soft" data-sc="guide" style="align-self:flex-start">${esc(tr('Comment estimer l’état ?'))}</button>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary big" data-sc="nouveau">${esc(tr('Commencer le scan'))}</button>${n || (enPages() && (SS.cl.pages || []).length) ? `<button class="btn small" data-sc="start">${esc(F('Reprendre ({0} cartes)', n))}</button>` : ''}</div>
        ${!SS.cl && !SS.pourLive && window.CallItPages && window.CallItClasseurs && CallItClasseurs.feuilleScan ? `<button class="btn" data-sc="pages" style="align-self:flex-start">${esc(tr('Une photo par page de classeur'))}</button>` : ''}
      </div>
    </div>`;
  }
  /* Sous la caméra, comme sur un appareil photo (28/12/2026 : « Prendre la photo » sur le côté cassait la symétrie,
     et trop de boutons) : le déclencheur rond au milieu, un simple mot de chaque côté. */
  function basCam() {
    const fin = (cls, mot) => `<button class="${cls}" data-sc="fin" ${live().length || FILE.length || DOUTE.length ? '' : 'disabled'}>${esc(tr(mot))}</button>`;
    if (!AUTO || V.err) return `<div class="pad sc-actions">${fin('btn primary', 'Terminer la session')}${V.err ? '' : photoInput('Ajouter des photos')}</div>`;
    return `<div class="pad sc-bas">${photoInput('Mes photos', 'sc-cote')}<button class="sc-dec" data-sc="photo" aria-label="${esc(tr('Prendre la photo'))}"></button>${fin('sc-cote', 'Terminer')}</div>`;
  }
  function viewCam() {
    return `<div class="sc">
      ${topBar(SS.cl ? sansTr(F('Scanner « {0} »', SS.cl.nom)) : SS.pourLive ? 'Scanner les cartes du live' : 'Ajouter des cartes', reglagesHtml())}
      <div class="pad sc-tot" id="sc-total">${totalCam()}</div>
      <div class="pad" id="sc-cambox">${camBody()}</div>
      <div class="pad sc-hint${AUTO ? ' mil' : ''}" id="sc-hint" aria-live="polite">${hintHtml()}</div>
      ${SS.cl ? `<div class="pad" id="sc-cl">${clHtml()}</div>` : ''}
      ${basCam()}
      <div class="pad"><div class="sc-strip" id="sc-strip">${stripHtml()}</div></div>
    </div>`;
  }
  // Fin de session : les cartes rangées par valeur, et le conseil de mesurer le centrage de celles qui valent le coup
  const TIERS = [[20, 'Plus de {0}', 'Une gradation ne vaut le coup que pour une carte chère ou très rare, en bon état et bien centrée : mesure son centrage, puis l’écran « À grader ? » compare la cote aux frais.'], [5, 'De {0} à {1}', 'À faire grader seulement si la carte est très rare et en très bon état.'], [0, 'Moins de {0}', ''], [-1, 'Sans cote', '']];
  /* Grande session (26/12/2026 : « plutôt que de faire une longue liste interminable, on pré-trie par rareté ») : les
     cartes à 5 € ou plus restent en haut, les autres sont rangées par rareté, la plus rare d'abord, dans des groupes à ouvrir. */
  const rangRar = c => { const r = rar(c); return !r || r === 'None' ? -1 : r === 'Common' ? 0 : r === 'Uncommon' ? 1 : r === 'Rare' ? 2 : r === 'Promo' ? 3 : /holo/i.test(r) ? 4 : r === 'Double rare' ? 5 : /special|hyper|rgb|black white|mega attack|futuristic/i.test(r) ? 9 : /illustration|character/i.test(r) ? 8 : /secret/i.test(r) ? 7 : 6; };
  function parRarete(xs, row) {
    const G = new Map(); for (const it of xs) { const c = BYKEY.get(it.key), n = rangRar(c) < 0 ? tr('Sans rareté') : tr(rarFr(c)); if (!G.has(n)) G.set(n, { n, k: rangRar(c), s: rangRar(c) < 0 ? '' : rarSymbole(c), xs: [] }); G.get(n).xs.push(it); }
    return [...G.values()].sort((a, b) => b.k - a.k).map(g => {
      const sum = g.xs.reduce((s, it) => s + (valOf(it) || 0), 0), off = g.xs.filter(it => it.off).length;
      g.xs.sort((a, b) => (valOf(b) || 0) - (valOf(a) || 0));
      return `<details class="sc-rar" data-rar="${esc(g.n)}"${V.rarOuv && V.rarOuv.has(g.n) ? ' open' : ''}><summary><b${g.s ? ' class="sc-rs"' : ''}>${g.s ? `<span class="rs-s" role="img" title="${esc(g.n)}" aria-label="${esc(g.n)}">${g.s}</span>` : esc(g.n)}</b><span class="small">${esc(nCards(g.xs.length - off))} · ${ownMoney(sum)}</span><i aria-hidden="true">›</i></summary><div class="list">${g.xs.map(row).join('')}</div></details>`;
    }).join('');
  }
  document.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('details.sc-rar')) return; V.rarOuv = V.rarOuv || new Set(); if (d.open) V.rarOuv.add(d.dataset.rar); else V.rarOuv.delete(d.dataset.rar); }, true);
  /* « Corriger » à la fin du scan (02/01/2027 : une carte mal reconnue ne pouvait qu'être retirée) : les autres cartes du même
     nom, sinon on la cherche. La carte garde sa place, son état et, si elle existe ainsi, sa langue. « Retirer » est dans la même fenêtre. */
  function autreCarte(id) {
    const it = SS.items.find(x => x.id === id), c0 = it && BYKEY.get(it.key); if (!c0) return;
    const d = document.createElement('dialog'), nom = norm(cardName(c0)); d.className = 'sheet';
    const memes = CARDS.filter(c => !c.x && c.key !== c0.key && norm(cardName(c)) === nom).sort((a, b) => (regDe(b) === regDe(c0)) - (regDe(a) === regDe(c0))).slice(0, 24);
    const grille = l => l.map(c => `<button type="button" class="sc-au" data-k="${esc(c.key)}" aria-label="${esc([cardName(c), setName(c.set), numCode(c)].join(' · '))}">${cimg(c)}<span class="sc-au-l"><span>${esc(numCode(c).replace(/^\S+ (?=\S)/, ''))}</span><b>${esc(setName(c.set))}</b></span></button>`).join('');
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="row"><b class="grow" style="font-size:var(--t-l)">${esc(tr('Laquelle est-ce ?'))}</b><button class="iconbtn" value="cancel" formnovalidate aria-label="${esc(tr('Fermer'))}">✕</button></div>
      <input class="fld" type="search" name="q" placeholder="${esc(tr('Nom ou numéro'))}" aria-label="${esc(tr('Nom ou numéro'))}" autocomplete="off"><div class="sc-aus">${grille(memes)}</div>
      <button type="button" class="linkbtn sc-au-non">${esc(tr('Retirer cette carte'))}</button></form>`;
    const g = d.querySelector('.sc-aus'); let t = 0;
    d.querySelector('form').addEventListener('submit', e => { if (!e.submitter || e.submitter.value !== 'cancel') e.preventDefault(); });
    d.querySelector('[name=q]').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { const q = e.target.value.trim(), r = q.length < 2 ? memes : (searchCards(new URLSearchParams({ q })) || []).slice(0, 30); g.innerHTML = grille(r) || `<p class="small">${esc(tr('Aucune carte trouvée.'))}</p>`; }, 200); });
    d.addEventListener('click', e => {
      // Au doigt : toucher un nom coupé par « … » le montre en entier (et le referme) ; l'image choisit la carte
      const l = e.target.closest('.sc-au-l'), dit = d.querySelector('.sc-au-l.vu'), n = l && l.querySelector('b'); if (dit) dit.classList.remove('vu');
      if (l && (l === dit || n.scrollWidth > n.clientWidth)) { if (l !== dit) l.classList.add('vu'); return; }
      const b = e.target.closest('[data-k]'), c = b && BYKEY.get(b.dataset.k);
      if (c) { it.key = c.key; it.reg = regDe(c); delete it.ld; if (!langsDe(c).includes(it.lang)) it.lang = langFor(c, { langs: [] }, ''); }
      else if (e.target.closest('.sc-au-non')) SS.items = SS.items.filter(x => x.id !== id);
      else { if (e.target === d) d.close(); return; }
      saveS(); d.close(); draw();
    });
    d.addEventListener('close', () => d.remove()); document.body.appendChild(d); d.showModal();
  }
  function viewFin() {
    const xs = live(), n = xs.length, k = xs.filter(it => !it.off).length;
    const tierOf = it => { const v = valOf(it); return v == null ? -1 : v >= seuil(20) ? 20 : v >= seuil(5) ? 5 : 0; };
    const row = it => {
      const c = BYKEY.get(it.key), v = valOf(it), t = tierOf(it), cond = it.cond || SS.cond;
      return `<div class="line sc-row${it.off ? ' off' : ''}"><input type="checkbox" class="sc-pick" data-id="${esc(it.id)}" ${it.off ? '' : 'checked'} aria-label="${esc(F('Ajouter {0}', cardName(c)))}"><a class="thumb" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c, { lang: it.lang })}</a><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span>${inCol(c) ? `<span class="small sc-owned">${esc(inCol(c) > 1 ? F('Déjà {0} dans ta collection', inCol(c)) : tr('Déjà dans ta collection'))}</span>` : ''}
        <span class="sc-sels"><select class="sc-ilang" data-id="${esc(it.id)}" aria-label="${esc(tr('Langue'))}">${langsListe(c, it.lang).map(l => `<option value="${l}" ${l === it.lang ? 'selected' : ''}>${esc(langName(l))}</option>`).join('')}</select><select class="sc-icond" data-id="${esc(it.id)}" aria-label="${esc(tr('État'))}">${CONDS.map(([ck, cn]) => `<option value="${ck}" ${ck === cond ? 'selected' : ''}>${esc(cn)}</option>`).join('')}</select></span>
        ${t >= 5 && !SS.pourLive ? `<a class="sc-measure ${t >= 20 ? 'hot' : ''}" href="#/centrage?carte=${encodeURIComponent(c.key)}">${icon('ruler', 14)} ${esc(tr('Mesurer le centrage'))}</a>` : ''}</span>
        <span class="px"><b class="num">${fmt(v)}</b><button class="linkbtn small" data-sc="autre" data-id="${esc(it.id)}">${esc(tr('Corriger'))}</button></span></div>`;
    };
    const reste = AUTO && n > 8 ? xs.filter(it => tierOf(it) < 5) : [];
    const groups = (reste.length ? TIERS.filter(([t]) => t >= 5) : TIERS).map(([t, label, tip]) => {
      const g = xs.filter(it => tierOf(it) === t).sort((a, b) => (valOf(b) || 0) - (valOf(a) || 0)); if (!g.length) return '';
      const sum = g.reduce((s, it) => s + (valOf(it) || 0), 0);
      return `<div class="sect between sc-tier"><b>${esc(t < 0 ? tr(label) : F(label, seuilTxt(t || 5), seuilTxt(20)))}</b><span class="small">${esc(nCards(g.length))}${t >= 0 ? ' · ' + ownMoney(sum) : ''}</span></div>${tip && !SS.pourLive ? `<div class="pad small sc-tip">${esc(tr(tip))}</div>` : ''}<div class="list">${g.map(row).join('')}</div>`;
    }).join('') + (reste.length ? `<div class="sc-rars">${parRarete(reste, row)}</div>` : '');
    return `<div class="sc">
      <div class="top"><button class="iconbtn" data-sc="back" data-back aria-label="${esc(tr('Reprendre le scan'))}">${icon('back')}</button><h1 class="title">${esc(tr('Fin de la session'))}</h1></div>
      <div class="pad"><div class="sc-total">${totalHtml()}</div></div>
      ${enPages() ? CallItPages.resteHtml() : ''}
      ${n && window.CallItPartageScans ? `<div class="pad">${CallItPartageScans.question()}</div>` : ''}
      ${n ? `<div class="pad sc-actions">${n > 1 ? `<button class="linkbtn small" data-sc="pickall">${bi(k === n, esc(tr('Tout cocher')), esc(tr('Tout décocher')))}</button>` : ''}${guideLink()}</div>${groups}
      <div class="pad sc-actions"><button class="btn primary" data-sc="addall" ${k ? '' : 'disabled'}>${esc(SS.pourLive ? (k > 1 ? F('Ajouter les {0} cartes au live', k) : tr('Ajouter la carte au live')) : k === n ? (n > 1 ? F('Ajouter les {0} cartes à ma collection', n) : tr('Ajouter la carte à ma collection')) : k > 1 ? F('Ajouter les {0} cartes cochées', k) : F('Ajouter la carte cochée'))}</button><button class="btn small" data-sc="back">${esc(tr('Reprendre le scan'))}</button><button class="linkbtn small" data-sc="clear">${esc(tr('Vider la session'))}</button></div>
      <p class="pad small sc-note">${esc(tr('Cotes Cardmarket, selon l’état et la langue.'))}</p>`
      : `<div class="pad"><div class="panel">${esc(tr('La session est vide.'))} <button class="linkbtn" data-sc="back">${esc(tr('Reprendre le scan'))}</button></div></div>`}
    </div>`;
  }

  function mount() {
    root = document.createElement('div');
    app.innerHTML = ''; app.appendChild(root);
    // Sur ordinateur, la barre du haut reste là comme sur les autres écrans (17/12/2026, test avec 6 profils)
    if (typeof tabs === 'function') app.insertAdjacentHTML('beforeend', `<div class="barre-ordi">${tabs('')}</div>`);
    draw();
  }
  function draw() {
    if (!root || !app.contains(root)) return;
    if (V.view === 'page') { if (enPages()) { CallItPages.vue(root); return; } V.view = 'setup'; }
    root.innerHTML = V.view === 'fin' ? viewFin() : V.view === 'setup' ? viewSetup() : viewCam();
    if (root._vue && root._vue !== V.view && !calmMotion()) for (const x of root.firstElementChild ? root.firstElementChild.children : []) x.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2, .8, .25, 1)' }); // on change d'étape
    root._vue = V.view;
    if (V.view === 'cam') {
      const vid = root.querySelector('#sc-video');
      if (vid && V.stream) { vid.srcObject = V.stream; vid.play().catch(() => {}); }
      if (!V.stream && !V.err) startCam();
      drawAsk();
    }
  }
  // Mise à jour sans refaire la vidéo (sinon l'image se coupe à chaque carte)
  function drawCam() {
    if (!root || V.view !== 'cam') return;
    const box = root.querySelector('#sc-cambox');
    if (box && !!V.err !== !!box.querySelector('.sc-nocam')) { draw(); return; }
    const set = (id, h) => { const el = root.querySelector(id); if (el) el.innerHTML = h; };
    set('#sc-total', totalCam()); set('#sc-strip', stripHtml()); if (SS.cl) set('#sc-cl', clHtml()); drawHint(); drawAsk();
    const fin = root.querySelector('[data-sc="fin"]'); if (fin) fin.disabled = !(live().length || FILE.length || DOUTE.length);
    const pop = root.querySelector('#sc-pop');
    if (pop && V.pop && Date.now() - V.popT < 1500) {
      pop.innerHTML = `<b class="num">${V.pop.v == null ? esc(tr('cote indisponible')) : '+' + ownMoney(V.pop.v)}</b><span>${esc(V.pop.name)}</span>`;
      pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
      const t = root.querySelector('.sc-sum'); if (t) { t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
      V.pop = null;
    }
  }
  function drawHint() { const el = root && root.querySelector('#sc-hint'); if (el) el.innerHTML = hintHtml(); }
  function drawAsk() { if (AUTO) drawHint(); const el = root && root.querySelector('#sc-ask'); if (el) { const h = askHtml(); el.innerHTML = h; el.classList.toggle('on', !!h); } const dec = root && root.querySelector('.sc-dec'); if (dec) dec.disabled = !!V.ask; }

  /* ---------- Actions ---------- */
  function fermer() { stopCam(); V.view = 'setup'; if (SS.cl && !live().length) { SS.cl = null; saveS(); } if (SS.pourLive) { SS.pourLive = false; saveS(); } if (navDepth > 0) { goingBack = true; history.back(); } else ADR.hash = '#/'; }
  function nouvelleSession() {
    videFile(); V.rarOuv = null; SS.items = []; if (SS.cl) { SS.cl.vides = []; SS.cl.force = null; if (enPages()) CallItPages.vider(); } saveS();
    Object.assign(V, { ask: null, again: null, seen: null, unsure: 0, gone: 0, hint: '', pop: null, ref: null, lastSig: null, garde: 0 });
  }
  // Ajoute les cartes cochées ; celles qu'on a décochées restent dans la session (on peut la vider ensuite)
  function addAll() {
    const xs = live().filter(it => !it.off); if (!xs.length) return;
    if (enPages() && CallItPages.enLecture()) { toast(tr('Encore quelques secondes : les dernières cartes sont en cours de lecture.')); return; }
    // Cartes d'un live (lives.js, 14/12/2026) : elles vont dans « Annoncer mon live », pas dans la collection
    if (SS.pourLive && window.CallItLives && CallItLives.ajouterCartes) {
      const n = CallItLives.ajouterCartes(xs.map(it => it.key)), done = new Set(xs.map(it => it.id));
      SS.items = SS.items.filter(it => !done.has(it.id)); SS.pourLive = false; saveS(); V.view = 'setup'; V.again = null; V.hint = '';
      stopCam(); ADR.hash = CallItLives.adresse ? CallItLives.adresse() : '#/lives/annoncer';
      setTimeout(() => toast(n > 1 ? F('{0} cartes ajoutées au live', n) : tr('Carte ajoutée au live')), 50);
      return;
    }
    retenirLangues(xs);
    const today = new Date().toISOString().slice(0, 10);
    const places = [];
    const qui = SS.cl && window.CallItClasseurs && CallItClasseurs.deClasseur ? CallItClasseurs.deClasseur(SS.cl.id) : quiVu(); // un classeur scanné : les cartes sont à sa personne
    for (const it of xs) { const id = newId(); collection.push(aQui({ id, key: it.key, lang: it.lang, cond: it.cond || SS.cond, rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: today, note: it.e1 ? tr('1re édition') : '' }, qui)); if (it.case != null) places.push([it.case, id]); }
    saveCol(); recordHistory();
    if (window.CallItPartageScans) for (const it of xs) CallItPartageScans.valider(it.id, it.key, 'gardee');
    const cl = SS.cl;
    if (cl && window.CallItClasseurs && CallItClasseurs.poserScan) {
      CallItClasseurs.poserScan(cl.id, places); if (enPages()) CallItPages.vider();
      const n = xs.length; SS.items = SS.items.filter(it => !xs.includes(it)); SS.cl = null; saveS(); V.view = 'setup'; V.again = null; V.hint = '';
      stopCam(); ADR.hash = '#/classeurs/' + cl.id;
      setTimeout(() => toast(sansTr(F(n > 1 ? '{0} cartes rangées dans « {1} »' : '1 carte rangée dans « {1} »', n, cl.nom))), 50);
      return;
    }
    const n = xs.length, done = new Set(xs.map(it => it.id)); SS.items = SS.items.filter(it => !done.has(it.id)); saveS(); V.view = 'setup'; V.again = null; V.hint = '';
    stopCam(); ADR.hash = '#/collection';
    setTimeout(() => toast(quiVu() ? (n > 1 ? sansTr(F('{0} cartes ajoutées à la collection de {1}', n, nomProche(quiVu()))) : motAjoutee()) : n > 1 ? tr(n + ' cartes ajoutées à ta collection') : tr('Carte ajoutée à ta collection')), 50);
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-sc]'); if (!el) return;
    const a = el.dataset.sc;
    if (a === 'guide') { e.preventDefault(); openGuide(); return; }
    if (a === 'gsel') { GSEL = el.dataset.v; const box = el.closest('.sc-guidebox'); if (box) box.innerHTML = guideHtml(); return; }
    if (!isScan()) return;
    if (a === 'close') fermer();
    else if (a === 'clvide' && SS.cl) { SS.cl.vides = (SS.cl.vides || []).concat(caseCourante()); SS.cl.force = null; saveS(); drawCam(); }
    else if (a === 'clcase' && SS.cl) { SS.cl.force = +el.dataset.v; saveS(); drawCam(); }
    else if (a === 'clordre' && SS.cl) { SS.cl.ordre = SS.cl.ordre === 'main' ? 'S' : 'main'; SS.cl.force = null; saveS(); drawCam(); }
    else if (a === 'lg') { cocheLangue(el.dataset.v); draw(); const b = root.querySelector(`[data-sc="lg"][data-v="${el.dataset.v}"]`); if (b) b.focus({ preventScroll: true }); }
    else if (a === 'photo') prendre(true);
    else if (a === 'doute') { const p = DOUTE.find(x => x.id === +el.dataset.v); if (p) demander(p); }
    else if (a === 'start') { V.view = vueScan(); draw(); }
    else if (a === 'pagesreste') CallItPages.terminer();
    else if (a === 'pages') CallItClasseurs.feuilleScan('page');
    // Nouveau scan : la session repart vide (09/12/2026 : l'historique de la fois d'avant restait affiché).
    // Les cartes jamais ajoutées à la collection de la session d'avant sont laissées de côté.
    else if (a === 'nouveau') { nouvelleSession(); V.view = vueScan(); draw(); }
    else if (a === 'setup') { stopCam(); V.ask = null; V.view = 'setup'; draw(); }
    else if (a === 'fin' && (FILE.length || DOUTE.length || live().some(it => it.neuf))) { V.finir = true; V.ask = null; verifier(); }
    else if (a === 'fin') { stopCam(); V.ask = null; V.view = 'fin'; draw(); window.scrollTo(0, 0); }
    else if (a === 'back') { V.view = vueScan(); draw(); }
    else if (a === 'again') { const c = V.again && BYKEY.get(V.again.key); if (c) add(c, V.again.lang, true, V.again.sur); }
    else if (a === 'dupyes') { const c = V.ask && BYKEY.get(V.ask.key), l = V.ask && V.ask.lang, sur = V.ask && V.ask.sur, t = V.ask && V.ask.text, n = SS.items.length; V.ask = null; if (c) { add(c, l, true, sur); if (SS.items.length > n) { noteLangue(SS.items[n], c, {}, t); demandeLangue(); } } else drawCam(); }
    else if (a === 'dupno') { V.ask = null; V.hint = 'Carte suivante !'; V.gone = 0; drawCam(); }
    else if (a === 'pickc') { const c = BYKEY.get(el.dataset.v), t = V.ask && V.ask.text, ph = V.ask && V.ask.ph; V.ask = null; if (c) ajoutMain(c, t, ph); else drawCam(); }
    else if (a === 'pickno') { V.ask = null; V.hint = 'Carte suivante !'; drawCam(); }
    else if (a === 'setlang') answer('lang', el.dataset.v);
    else if (a === 'setcond') answer('cond', el.dataset.v);
    else if (a === 'skip') answer();
    else if (a === 'retry') { V.err = ''; draw(); }
    else if (a === 'autre') autreCarte(el.dataset.id);
    else if (a === 'del') { SS.items = SS.items.filter(it => it.id !== el.dataset.id); saveS(); draw(); }
    else if (a === 'clear') { SS.items = []; saveS(); V.view = 'setup'; draw(); }
    else if (a === 'addall') addAll();
    else if (a === 'pickall') { const xs = live(), on = xs.every(it => !it.off); xs.forEach(it => { it.off = on; }); saveS(); draw(); }
    if (AUTO && V.finir) verifier();
  });
  /* Code du set et numéro tapés : « M2a 070 », « M2a070 », « M2A 070/193 », « sv2a-25 », « base1 4/102 », ou le numéro seul
     tel qu'il est imprimé (« 070/193 »). Avant (09/12/2026) : sans espace, ou sans le code du set, « Carte introuvable ». */
  const sansZero = n => String(n).toLowerCase().replace(/^0+(?=\w)/, '');
  const codeSet = x => String(x || '').toLowerCase().replace(/[\s_-]+/g, '');
  // Exemple de numéro dans la case : un numéro du set de la session (« 0101 » pour une Gem Pack), sinon « 070 »
  function numExemple() { const k = codeCase(), c = k && CARDS.find(x => x.set && codeImprime(x.set) === k); return c ? String(c.num) : '070'; }
  // Le code du set des dernières cartes de la session, tel qu'imprimé (CBB7C, M2a) : la case « Code » est déjà remplie
  function codeProbable() {
    for (let i = SS.items.length - 1; i >= 0; i--) { const c = BYKEY.get(SS.items[i].key); if (c && c.set && c.set.reg !== 'en') return c.set.id; }
    return '';
  }
  // Le même, tel qu'on le lit sur la carte (« CRI », « SM1+ »), pour la case « Code »
  function codeCase() {
    for (let i = SS.items.length - 1; i >= 0; i--) { const c = BYKEY.get(SS.items[i].key), k = c && codeImprime(c.set); if (k) return k; }
    return '';
  }
  function byCode(q) {
    let tot = '';
    const t = String(q || '').trim().toLowerCase().replace(/\s*\/\s*(\d+)/, (_, x) => { tot = x; return ''; }).replace(/[\s_-]+/g, ' ').trim();
    if (!t) return null;
    const parts = t.split(' ').filter(Boolean), tries = [];
    if (parts.length >= 2) { tries.push([parts.slice(0, -1).join(''), parts[parts.length - 1]]); tries.push([parts.slice(1).join(''), parts[0]]); }
    // tout collé (« m2a070 ») : on coupe là où le début est un code de set qui existe
    const colle = parts.join('');
    for (let k = colle.length - 1; k > 0; k--) if (/^\d{1,3}[a-z]?$/.test(colle.slice(k))) tries.push([colle.slice(0, k), colle.slice(k)]);
    // le numéro seul (« 070/193 » ou « 070 »)
    const seul = parts.length === 1 && /^[a-z]{0,3}\d{1,3}[a-z]?$/.test(parts[0]) ? parts[0] : '';
    for (const [code, num] of tries) {
      const hits = CARDS.filter(c => !c.x && c.set && codesTapes(c.set).some(k => codeSet(k) === code) && sansZero(c.num) === sansZero(num));
      if (hits.length) return hits[0];
    }
    if (!seul) return null;
    // Numéro seul : parmi les cartes proposées et les sets de la session, sinon (avec le total « /193 ») dans tous les sets
    const ss = setsSession(), proposes = new Set(((V.ask && V.ask.cands) || []).map(k => BYKEY.get(k)).filter(Boolean).map(c => c.set.id));
    const okTot = c => !tot || sansZero(typeof totN === 'function' ? totN(c) : c.set.count) === sansZero(tot) || String(c.set.count) === sansZero(tot);
    const xs = CARDS.filter(c => !c.x && c.set && sansZero(c.num) === sansZero(seul) && okTot(c));
    const pref = xs.filter(c => proposes.has(c.set.id) || ss.has(c.set.id));
    if (pref.length) return pref.sort((a, b) => (ss.get(b.set.id) || 0) - (ss.get(a.set.id) || 0))[0];
    if (!tot) return null;
    const reg = regSession(), dans = reg ? xs.filter(c => regDe(c) === reg) : xs;
    return dans.length === 1 ? dans[0] : xs.length === 1 ? xs[0] : null;
  }
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-sc-form="code"]'); if (!f || !isScan()) return;
    e.preventDefault();
    /* Deux cases (16/12/2026 : « demander le code en bas à gauche et le numéro ensuite ») : le code du set, déjà
       rempli avec celui des cartes de la session (un album est rangé par set), puis le numéro. « 0803/07 » ou « 070/193 »
       tapés en entier marchent aussi. Le numéro seul, sans code, comme avant. */
    const code = ((f.querySelector('#sc-code') || {}).value || '').trim(), num = ((f.querySelector('#sc-num') || {}).value || '').trim();
    const c = num ? byCode(code ? code + ' ' + num : num) || byCode(num) : byCode(code);
    if (!c) {
      if (V.ask) { V.ask.err = 'Carte introuvable : vérifie le code et le numéro.'; V.ask.code = code; V.ask.num = num; }
      drawAsk(); const i = root && root.querySelector(num ? '#sc-num' : '#sc-code'); if (i) i.focus(); return;
    }
    const t = V.ask && V.ask.text, ph = V.ask && V.ask.ph; V.ask = null; ajoutMain(c, t, ph); verifier();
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
    else if (it && t.classList.contains('sc-ilang')) {
      const c = BYKEY.get(it.key), j = c && !langsDe(c).includes(t.value) && jumelle(c, t.value);
      if (j) { it.key = j.key; it.reg = regDe(j); } // même carte, édition de l'autre région
      it.lang = t.value; it.lp = 1; it.main = 1; saveS(); draw();
    }
    else if (it && t.classList.contains('sc-icond')) { it.cond = t.value; saveS(); draw(); }
  });
  // Téléphone en veille ou autre onglet : on coupe la caméra, et on la rallume au retour
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopCam();
    else if (isScan() && V.view === 'page' && root && app.contains(root)) draw();
    else if (isScan() && V.view === 'cam' && root && app.contains(root)) startCam();
  });

  /* ---------- Le bouton de scan ---------- */
  // Depuis le 30/11/2026 : « Scanner » ouvre le choix « Une carte / Un album » (voyage.js) ; « Une carte » mène à
  // « Scanner une carte » (#/scanner : recto, verso, détails), qui mesure le centrage et analyse l'état.
  const versScanner = () => { if (window.CallItScanner) CallItScanner.neuf(''); if (ADR.hash.startsWith('#/scanner')) render(); else ADR.hash = '#/scanner'; };
  const choix = () => { if (window.CallItScanSheet) CallItScanSheet(); else versScanner(); };
  window.CallItScanChoice = () => { if (PKM) choix(); else { const i = document.getElementById('scanfile'); if (i) i.click(); } };
  // Le bouton appareil photo de l'accueil ouvre le même choix
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('label.iconbtn[for="scanfile"]');
    if (!l || !PKM || e.target.closest('dialog')) return;
    e.preventDefault(); choix();
  }, true);

  /* ---------- Branchement dans l'appli ---------- */
  ecran(function () {
    const r = route();
    if (DB && S.face && r === 'etats') { document.title = tr('Comment estimer l’état d’une carte') + ' · CallIt!'; if (root) { stopCam(); root = null; } app.innerHTML = viewEtats() + tabs(''); return true; }
    if (DB && S.face && isScan()) {
      document.title = tr('Ajouter des cartes') + ' · CallIt!';
      if (!PKM) { ADR.hash = '#/'; return true; }
      if (root && app.contains(root)) { if (V.view === 'cam') drawCam(); else draw(); return true; }
      if ((V.view === 'cam' && !SS.pourLive || V.view === 'page') && !V.direct) V.view = 'setup'; V.direct = false; // en revenant sur l'écran : d'abord les réglages (la liste « fin » reste ouverte)
      mount();
      return true;
    }
    if (root) { stopCam(); root = null; }
  });
  if (DB && S.face && (isScan() || route() === 'etats')) render();
  // Pour les essais automatiques (outils/test_scan_album_region.mjs) : rien d'autre ne s'en sert
  // Scanner un classeur (classeurs.js) : nouvelle session tournée vers ce classeur
  function classeur(o) {
    if (window.CallItPages) CallItPages.vider();
    videFile(); SS.items = []; SS.cl = { page: !!o.page, pages: [], id: o.id, nom: o.nom, format: FMT[o.format] ? o.format : '3x3', debut: Math.max(0, o.debut | 0), ordre: o.ordre === 'main' ? 'main' : 'S', vides: [], force: null };
    nouvelleSession(); V.view = vueScan(); // la caméra tout de suite (01/01/2027) ; langue et état sont dans le bouton du haut
    if (isScan()) draw(); else { V.direct = true; ADR.hash = '#/scan'; }
  }
  // Scanner les cartes d'un live (lives.js) : nouvelle session, caméra tout de suite, fin = « Ajouter au live »
  function pourLive() {
    videFile(); SS.items = []; SS.cl = null; SS.pourLive = true; saveS();
    Object.assign(V, { ask: null, again: null, seen: null, unsure: 0, gone: 0, hint: '', pop: null, ref: null, lastSig: null, garde: 0 }); V.view = 'cam';
    if (isScan()) draw(); else ADR.hash = '#/scan';
  }
  /* Hors de la fenêtre du scan, les mêmes mots mènent au même endroit (01/01/2027) : data-cartes ouvre la caméra pour ajouter des
     cartes, data-classeur une photo par page. La fenêtre du scan (voyage.js) s'occupe de ses propres liens. */
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[data-cartes], a[data-classeur]'); if (!a || a.closest('dialog')) return;
    if (a.hasAttribute('data-cartes')) { e.preventDefault(); cartes(); }
    else if (window.CallItClasseurs && CallItClasseurs.choisirScan) { e.preventDefault(); CallItClasseurs.choisirScan(); }
  });
  // « Des cartes » de la fenêtre du scan (24/12/2026) : la caméra tout de suite ; des cartes pas encore validées : « Reprendre » d'abord
  function cartes() {
    if (live().length) { V.view = 'setup'; if (isScan()) draw(); else ADR.hash = '#/scan'; return; }
    SS.cl = null; SS.pourLive = false; nouvelleSession(); V.view = 'cam';
    if (isScan()) draw(); else { V.direct = true; ADR.hash = '#/scan'; }
  }
  window.CallItScanAlbum = { cartes, fermer, reglages: reglagesHtml, onText, add, FILE, DOUTE, lirePhoto, traiter, corrections, SIGLES, demandeLangue, answer, caseLue, caseChoisie, langueADemander, langueDite, langName, saveS, draw, jumelle, permises, prepare: () => getOcr().then(() => { lecteurPret = true; }), SS, V, byCode, classeur, pourLive };
})();
