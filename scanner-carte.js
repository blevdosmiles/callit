/* CallIt! · « Scanner une carte » (#/scanner), demandé le 28/11/2026 (maquette apercus/scanner-une-carte) :
   un seul écran avec le RECTO (photo ou fichier), le VERSO (facultatif, pareil), puis jusqu'à 6 photos de détails (gros plans,
   photos sous une lampe). Il remplace l'Analyse poussée (#/lumiere renvoie ici) et les étapes Recto puis Verso de « Analyser la
   carte » (#/analyse sans photo renvoie ici). Le résultat de l'analyse reste l'écran d'avant (présentation v25 verrouillée).
   - Chaque photo de face est calée toute seule (CallItRedresse.chargerAuto, redresse.js). Coins pas trouvés, ou « Recadrer » :
     l'écran du calage de #/analyse s'ouvre, puis on revient ici.
   - Sans compte : « Scanner la carte » = la reconnaissance gratuite d'avant (runScan, app/scan-photo.js).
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
  const SC = { busy: '', files: {}, det: [], recal: '', aCaler: {} };
  let NUM = 0;
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const R = () => window.CallItRedresse || {};
  const tel = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const souffle = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  // Changer de face comme le bouton Recto / Verso de l'écran du centrage (redresse.js garde aussi le calage de chaque face)
  function face(f) { if (typeof ctrFace === "function") ctrFace(f); } // ctrFace (app/analyse.js) pose un bouton caché si l’écran n’en a pas

  /* ---------- Nouvelle carte ---------- */
  function neuf(key) {
    if (typeof ctrRepart === 'function') ctrRepart();
    CTR.key = key || ''; CTR.first = false; CTR.lang = ''; CTR.ed1Vu = ''; SC.fixe = key || ''; CTR.scan = false;
  }
  // Les photos de la carte d'avant s'oublient aussi quand une analyse gardée s'ouvre (31/12/2026) : « Ajouter l'arrière » les reprenait
  document.addEventListener('callit-ctr-repart', () => {
    SC.files = {}; SC.det = []; SC.busy = ''; SC.recal = ''; SC.aCaler = {}; SC.cle = false; SC.sans = false; SC.autre = false; SC.lireApres = null; SC.dosVu = null; SC.suite = ''; SC.ajoutee = ''; SC.choix = false; SC.lectP = null; SC.lueCle = ''; SC.luFichier = null; SC.fixe = '';
  });

  /* ---------- La carte, validée dès le recto ---------- */
  // 30/11/2026 : « on peut juste faire valider la carte quand on fait le recto ». La lecture gratuite (runScan) part
  // dès la photo du recto ; sûre, la carte est prise ; pas sûre, « Laquelle est-ce ? » se choisit ici. Ainsi, après l'analyse,
  // on arrive toujours sur la page de l'Analyse complète, à partager. SC.cle : la carte vient de cet écran (une autre photo du
  // recto la remet en jeu) ; SC.sans : « Je ne la trouve pas », on continue sans carte.
  /* 26/12/2026 (« c'est super chiant de pas pouvoir commencer à mesurer le centrage pendant qu'il la reconnaît ») : la
     lecture continue derrière « Cadrer la carte » et « Vérifier le centrage ». Son résultat ne redessine jamais l'écran sous un
     doigt posé (trait ou coin en cours de déplacement), ni pendant le calage. */
  let doigt = 0;
  document.addEventListener('pointerdown', () => { doigt = Date.now(); }, true);
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { doigt = 0; }, true));
  function rendDoux() {
    if (R().ouvert && R().ouvert()) return; // le calage redessine lui-même en se fermant
    if (doigt && Date.now() - doigt < 20000) { document.addEventListener('pointerup', () => setTimeout(rendDoux, 60), { once: true }); return; }
    if (route() === 'scanner' || route() === 'centrage') render();
  }
  function lireCarte(file) { SC.lueCle = ''; return (SC.lectP = lireCarte0(file)); }
  /* 28/12/2026 (Mew-ex 30 ans, posée sur un tissu, dans une pochette) : bords introuvables sur la photo, la lecture
     comparait un cadre au hasard et ne proposait que d'autres cartes. Une fois la carte cadrée par la personne, ses 4 coins sont
     connus : on relit la photo avec eux. Une fois par cadrage, et jamais si la carte est déjà trouvée ou choisie. */
  function relireCalee() {
    const f = SC.files.recto; if (!f || CTR.key || SC.sans || SC.lireApres || SC.busy || SC.aCaler.recto || (R().ouvert && R().ouvert())) return;
    const c = R().contour && R().contour('recto'); if (!c || !c.q || (!c.main && (SC.calOk || {}).recto)) return;
    const cle = c.q.flat().map(v => v.toFixed(3)).join(); if (SC.lueCle === cle) return;
    SC.lueCle = cle; SC.lectP = relire0(f, c);
  }
  async function relire0(file, c) {
    const im = await charge(c.src), cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0);
    const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.95)); if (!b || SC.files.recto !== file || CTR.key) return;
    const calee = new File([b], 'carte.jpg', { type: 'image/jpeg' }); calee.callitQ = c.q;
    return lireCarte0(file, calee);
  }
  async function lireCarte0(file, calee) {
    SC.toutes = false; SC.ajoutee = ''; CTR.itemId = null; CTR.prob = ''; // autre photo du recto : c'est peut-être un autre exemplaire (sa mesure ne va plus sur celui d'avant)
    // Carte d'une photo précédente (choisie ou reconnue, pas donnée par la fiche) : la nouvelle photo du recto la remet en jeu.
    // Avant, une carte choisie dans « Ma carte » restait pour les photos suivantes (4/12/2026 : « restait bloqué sur
    // l'ancienne carte en mémoire »).
    if (SC.cle || (CTR.key && CTR.key !== SC.fixe)) { CTR.key = ''; CTR.ref = null; SC.cle = false; }
    SC.autre = false; SC.sans = false;
    if (CTR.key || typeof runScan !== 'function') { SC.refVu = true; return; }
    const n = SC.nLect = (SC.nLect || 0) + 1;
    await runScan(calee || file, { reste: true });
    if (SC.files.recto !== file || SC.nLect !== n) return; // une autre photo, ou une lecture plus récente, entre-temps
    SC.luFichier = file; const mesure = route() === 'centrage' && R().mesure ? R().mesure() : null; // avant que la carte ne change les traits
    const st = typeof scanState !== 'undefined' ? scanState : null;
    if (st && st.sure && st.results && st.results[0] && !CTR.key) { const av = CTR.type; CTR.key = st.results[0].key; CTR.ref = null; SC.cle = true; edition1(st); if (typeof ctrAdapteType === 'function') ctrAdapteType(av); }
    // Pas encore choisie, mais toutes les propositions sont du même type (e-Card…) : les traits s'y adaptent déjà (28/12/2026)
    else if (st && !CTR.key && typeof ctrTypeProbable === 'function') { const av = CTR.type; CTR.prob = ctrTypeProbable(st.results); ctrAdapteType(av); }
    if (calee && route() === 'ma-carte') render(); else rendDoux();
    const ref = SC.refP = (mesure ? contourMesure(mesure) : calerParRef()).catch(() => false);
    ref.then(() => { if (SC.refP === ref) SC.refP = null; if (SC.files.recto !== file || SC.refVu) return; SC.refVu = true; if (route() === 'scanner') render(); }); // contour confirmé ou non : la vignette le dit (etatContour)
    coteAttend(langueChoisie());
    if (!calee) sensJa(file).catch(() => {});
  }
  // Carte toujours inconnue et sens incertain : le lecteur japonais, une fois la lecture finie (cartes japonaises et chinoises couchées)
  async function sensJa(file) {
    const libre = () => SC.files.recto === file && !CTR.key && !SC.busy && route() === 'scanner' && SC.tourneeMain !== file && SC.droite !== file && !((R().contour && R().contour('recto')) || {}).main;
    if (!libre() || GAME === 'sport') return;
    const n = await sensTexte(file, true); if (n == null || !libre()) return;
    if (!n) { SC.droite = file; return; }
    const t = await CallItEmpreinte.quart(file, n); if (!t || !libre()) return;
    SC.droite = t; await charger('recto', t, true);
  }
  // Tampon « Edition 1 » repéré par la lecture (runScan) : « 1re édition » est cochée pour cet exemplaire, avec un mot pour vérifier
  // Langue lue sur la carte (attaques, « Weakness »…) : la langue de l'exemplaire est choisie toute seule (07/12/2026)
  function edition1(st) {
    if (st && st.ed1 && st.ed1 === CTR.key) { CTR.first = true; CTR.ed1Vu = CTR.key; }
    if (st && st.via === 'ia' && st.ia && st.ia.reverse && st.results && st.results[0] && st.results[0].key === CTR.key) CTR.rev = CTR.key; // vue sur la photo
    if (st && st.langue && !CTR.lang && st.results && st.results[0] && st.results[0].key === CTR.key) { CTR.lang = st.langue; CTR.langVue = { key: CTR.key, l: st.langue }; }
  }
  /* Langue de l'exemplaire, une fois la carte connue (22/12/2026 : « la langue n'est toujours pas présélectionnée »,
     Mewtwo-ex 30 ans, texte blanc sur l'illustration). D'abord le texte déjà lu ; s'il ne dit rien (mal lu, ou lecture arrêtée
     à 10 s), la carte remise à plat est relue de plus près, zone des attaques puis nom, jusqu'à ce qu'une langue sorte. La carte est
     affichée pendant ce temps. Rien de lisible : rien de coché, on ne devine pas. */
  // Carte ajoutée avant la fin de cette lecture (24/12/2026) : l'écran montrait le drapeau italien et la collection gardait « français ».
  // L'exemplaire ajouté d'ici prend la langue affichée.
  function langueRangee() {
    const it = CTR.lang && SC.ajoutee && SC.ajoutee === CTR.key && collection.find(x => x.id === CTR.itemId);
    if (it && it.lang !== CTR.lang) { it.lang = CTR.lang; saveCol(); }
  }
  // ailleurs : la photo de « Mesurer le centrage » (langueDe). Là, seul le haut (la carte, sa langue) est remplacé : la page n'est pas redessinée sous le doigt.
  let photoAilleurs = null;
  function langueDe(file, st) {
    photoAilleurs = file; edition1(st);
    return langueChoisie(file, st);
  }
  function exemplaire() {
    const el = document.querySelector('.ctr-tete'), c = BYKEY.get(CTR.key); if (!el || !c) return;
    const t = document.createElement('template'); t.innerHTML = ctrTete(c); if (t.content.firstElementChild) el.replaceWith(t.content.firstElementChild);
  }
  /* La cote dépend de la langue : sa place est gardée jusqu'à ce que la langue soit lue, au plus 2 s après la fin de l'animation
     (31/12/2026 : « 212 € » s'affichait, puis « 181 € » une fois le français lu) */
  function coteAttend(lecture) {
    const k = CTR.key; if (!k || CTR.lang) return;
    const att = oui => app.querySelectorAll('.scn-cote').forEach(e => e.classList.toggle('att', oui)), montre = () => { if (SC.coteAtt !== k) return; SC.coteAtt = ''; att(false); ECART.neuve(); };
    SC.coteAtt = k; att(true);
    lecture.catch(() => {}).then(montre); ECART.finie().then(() => setTimeout(montre, 2000));
  }
  async function langueChoisie(ailleurs, etatLu) {
    const st = ailleurs ? etatLu : stLu(), k = CTR.key, file = ailleurs || SC.files.recto, c = k && typeof BYKEY !== 'undefined' && BYKEY.get(k);
    if (!c || !file || CTR.lang || !c.langs || (c.langs.length < 2 && c.set.reg !== 'en') || typeof langueLue !== 'function') return;
    const encore = () => CTR.key === k && (ailleurs ? photoAilleurs : SC.files.recto) === file && !CTR.lang;
    const pose = l => { if (l && encore()) { CTR.lang = l; CTR.langVue = { key: k, l }; if (ailleurs) exemplaire(); else { langueRangee(); if (route() === 'scanner') render(); } } return !!l; };
    try {
      // La langue imprimée à côté du code du set (« CRI FR »), sur les cartes récentes
      if (c.set.reg === 'en' && CODES_INT[c.set.id]) { await scanCadre(file); if (!encore() || pose(langueCadre(c, file))) return; }
      if (typeof chargerAttaques === 'function') await chargerAttaques();
      let texte = (st && st.texte) || '';
      if (!encore() || pose(langueLue(c, texte) || langueProche(c, texte))) return;
      const carte = await carteAPlat(file); if (!carte || !encore()) return;
      const lire = await lecteurDe(), W = carte.naturalWidth, H = carte.naturalHeight;
      /* Une bande de la carte, agrandie, en gris. clair : le canal le plus clair (texte foncé sur fond coloré) ; local : chaque point
         comparé à la moyenne autour de lui (texte cerné de blanc sur une illustration) ; inverse : texte blanc. */
      const zone = (y0, y1, mode) => {
        const q = 1700 / W, v = document.createElement('canvas'); v.width = 1700; v.height = Math.round((y1 - y0) * H * q);
        const g = v.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
        g.filter = mode === 'gris' ? 'grayscale(1) contrast(1.4)' : mode === 'inverse' ? 'grayscale(1) invert(1) contrast(1.8)' : 'none';
        g.drawImage(carte, 0, y0 * H, W, (y1 - y0) * H, 0, 0, v.width, v.height);
        if (mode === 'clair' || mode === 'local') { const D = g.getImageData(0, 0, v.width, v.height); (mode === 'clair' ? grisClair : grisLocal)(D); g.putImageData(D, 0, 0); }
        return v;
      };
      for (const [y0, y1, f, psm] of [[.5, .97, 'gris', '6'], [.5, .97, 'clair', '11'], [.5, .97, 'local', '11'], [0, .14, 'gris', '6'], [.5, .97, 'inverse', '11']]) {
        if (!encore()) return;
        texte += '\n' + await lire(zone(y0, y1, f), psm, '', encore);
        if (pose(langueLue(c, texte) || langueProche(c, texte))) return;
      }
    } catch (e) { /* langue non trouvée : à cocher à la main */ }
  }
  function grisClair(D) { const p = D.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(p[i], p[i + 1], p[i + 2]); }
  function grisLocal(D) {
    const p = D.data, w = D.width, h = D.height, r = 22, L = new Uint8Array(w * h), S = new Uint32Array((w + 1) * (h + 1));
    for (let y = 0, i = 0; y < h; y++) for (let x = 0, a = 0; x < w; x++, i++) { a += L[i] = (p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2]) / 3; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + a; }
    for (let y = 0, i = 0; y < h; y++) { const y0 = Math.max(0, y - r) * (w + 1), y1 = Math.min(h, y + r) * (w + 1), dy = (y1 - y0) / (w + 1);
      for (let x = 0; x < w; x++, i++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r), m = (S[y1 + x1] - S[y0 + x1] - S[y1 + x0] + S[y0 + x0]) / ((x1 - x0) * dy); p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = Math.max(0, Math.min(255, 140 + (m - L[i]) * 3)); } }
  }
  // La photo du recto remise à plat (contour trouvé, sinon la photo entière)
  async function carteAPlat(file) {
    try { const c = await R().carteDe(file); return c.ok ? await charge(R().warp(c.im, c.q, 0, 1600)) : c.im; } catch (e) { return null; }
  }
  /* La carte est connue : il ne reste qu'à comparer le texte aux noms de SES attaques et à son nom, dans chaque langue. On accepte
     donc des lettres mal lues (« Photcn Bulets »), si une langue passe nettement devant les autres. */
  function langueProche(c, texte) {
    const net = x => norm(x || '').replace(/[^a-z0-9]+/g, ' ').trim(), t = net(texte); if (t.length < 8) return '';
    // Le nom de la carte, seulement s'il est propre à une langue (« Dracaufeu », pas « Mewtwo-ex » ni « Gengar »)
    const nom = l => net((c.n || {})[l]), noms = c.langs.filter(l => l !== 'en' && !Object.keys(c.n || {}).some(k => k !== l && nom(k) === nom(l))).map(l => [nom(l), [l]]);
    const atk = typeof ATTAQUES !== 'undefined' && ATTAQUES ? ATTAQUES.filter(([, cs, lg]) => lg.length && cs.includes(c)).map(([n, , lg]) => [net(n), lg]) : [];
    // Une langue de la carte sans aucune attaque connue : « Maledizione » (it) ressemblerait trop à « Malédiction » (fr). Pas de réponse.
    if (c.langs.some(l => !atk.some(([, lg]) => lg.includes(l)))) return '';
    noms.push(...atk);
    const best = {};
    for (const [n, lg] of noms) { if (n.length < 8) continue; const s = ressemble(n, t); for (const l of lg) if (c.langs.includes(l)) best[l] = Math.max(best[l] || 0, s); }
    const r = Object.entries(best).sort((a, b) => b[1] - a[1]);
    return r[0] && r[0][1] >= .75 && (!r[1] || r[0][1] - r[1][1] >= .15) ? r[0][0] : '';
  }
  /* Bords pas trouvés sur la photo du recto, mais carte connue : son dessin sert à retrouver les contours (contour-ref.js,
     idée du 15/12/2026). L'image affichée pour la carte (même dessin, parfois une autre langue) sert de référence. */
  const refImage = c => { try { const l = imgOrder(c, PKM ? prefLang(c) : 'x')[0]; return l ? imgUrl(c, l, 'high') : null; } catch (e) { return null; } };
  async function calerParRef() {
    // Ce calcul prend jusqu'à plus d'une seconde et figeait l'animation (tapis, retournement, descente des boutons) : il attend que plus
    // rien ne bouge (31/12/2026), ou « Centrage » (contourVite). La personne est partie mesurer entre-temps : la comparaison se fait là-bas.
    const vite = new Promise(r => { SC.refVite = r; }); await null; await Promise.race([ECART.finie(), vite]); if (route() === 'centrage') return contourMesure();
    /* 22/12/2026 (Lugia en toploader : « il a du mal à trouver le cadre avec le toploader encore ») : tant que la carte
       n'était pas validée (« Laquelle est-ce ? »), le contour restait celui des bords, donc le toploader. La carte la plus
       probable prête déjà son dessin ; si une autre est choisie ensuite, on recommence avec la sienne. */
    const st0 = stLu(), k0 = CTR.key || (st0 && st0.results && st0.results[0] && st0.results[0].key) || '';
    const c = k0 && typeof BYKEY !== 'undefined' && BYKEY.get(k0), file = SC.files.recto;
    if (!c || !file || ((SC.calOk || {}).recto && SC.refCle === k0) || CTR.side !== 'recto' || !R().parReference) return false;
    // Contour déjà sûr : seulement comparé à l'image de la carte, et remplacé s'il est faux (29/12/2026, redresse.js, o.verifie)
    const verifie = !!((SC.calOk || {}).recto && !SC.refCle && !SC.carre);
    const fait = k0 + '|' + file.name + '|' + file.size + '|' + file.lastModified; if (SC.refFait === fait) return false; SC.refFait = fait;
    // Carte pas encore validée : si la première proposition n'est pas dans la photo, les deux suivantes sont essayées (24/12/2026)
    const ici = () => route() === 'scanner'; // la personne est partie caler ou mesurer : sa photo ne bouge plus toute seule
    if (!ici()) { SC.refFait = ''; return false; }
    const L = CTR.key || verifie ? [c] : [...new Set([c, ...((st0 && st0.results) || []).slice(0, 3)])]; let ok = false, cle = k0;
    for (let i = 0; i < L.length && !ok; i++) { if (i && (!ici() || SC.files.recto !== file || CTR.key || CTR.side !== 'recto')) break; ok = await R().parReference(refImage(L[i]), { suite: i < L.length - 1, si: () => ici() && (!CTR.key || CTR.key === L[i].key), verifie, doux: true }); if (ok) cle = L[i].key; await new Promise(r => setTimeout(r, 0)); }
    if (!ok && !ici()) { SC.refFait = ''; return contourMesure(); } // « Centrage » touché pendant la comparaison : elle se finit là-bas
    // 'garde' (18/12/2026) : le contour trouvé sur les bords est confirmé par l'image de la carte et gardé tel quel
    if (ok && SC.files.recto === file && R().trouvee) { (SC.calOk = SC.calOk || {}).recto = ok !== 'approx' && R().trouvee(); SC.approx = ok === 'approx'; } // retrouvée de justesse : « Cadrer la carte » s'ouvrira avant les traits
    if (ok && SC.files.recto === file) SC.refCle = cle;
    if (ok && SC.files.recto === file) { if (window.CallItEtape) CallItEtape(ok === 'garde' ? 'parcours/contour-confirme-par-image' : 'parcours/contour-par-reference'); if (route() === 'scanner') render(); }
    return ok;
  }
  /* Carte reconnue alors que l'écran du centrage est déjà ouvert (30/12/2026) : ses bords sont comparés à son image là aussi, pas
     seulement les traits verts. Contour bon, ou au moindre doute : rien ne bouge. Contour faux : la photo est remise à plat et les
     traits sont reposés, à vérifier ; si la personne en avait déjà réglé, « Garder mes traits » rend sa photo et ses traits.
     Jamais sous un doigt posé, ni sur une face validée ou cadrée à la main. m : la mesure d'avant l'arrivée de la carte. */
  const surMesure = img => route() === 'centrage' && CTR.scan && CTR.side === 'recto' && CTR.img === img && !CTR.okd.has(img) && !(R().ouvert && R().ouvert());
  const leverDoigt = async () => { while (doigt && Date.now() - doigt < 20000) await new Promise(r => setTimeout(r, 80)); };
  async function contourMesure(m) {
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key), file = SC.files.recto, k = CTR.key; m = m || (R().mesure && R().mesure());
    if (!c || !file || !m || SC.contour || SC.refCle === k || !surMesure(m.img) || !R().trouvee()) return false;
    const url = refImage(c), regles = typeof ctrTouche === 'function' && ctrTouche(m.img, m.L), fin = Date.now() + 6000; if (!url) return false;
    SC.contour = true; rendDoux(); let ok = false, vu = false, av = m; // « Valider » attend ce contrôle (attendCarte, centrage-verifier.js), 6 s au plus
    try {
      for (let n = 0; n < 3 && !vu && Date.now() < fin; n++) {
        await leverDoigt(); if (!surMesure(m.img)) break;
        const tard = new Promise(r => setTimeout(() => r('tard'), Math.max(0, fin - Date.now())));
        ok = await Promise.race([R().parReference(url, { verifie: true, si: () => { if (doigt || Date.now() > fin || !surMesure(m.img)) return false; vu = true;
          if (typeof ctrTouche === 'function' && ctrTouche(m.img, CTR.L)) av = R().mesure(); return true; } }), tard]);
        if (ok === 'tard') { ok = false; break; }
      }
    } catch (e) { ok = false; }
    SC.contour = false; if (SC.files.recto !== file) return false;
    if (vu) SC.refCle = k; // comparé : le Scanner ne recommence pas sur une photo déjà mesurée
    if (ok === true && CTR.img !== m.img) {
      R().neuf(); (SC.calOk = SC.calOk || {}).recto = true;
      if (window.CallItEtape) CallItEtape('parcours/contour-par-reference');
      const dit = T('Bords de la carte corrigés, vérifie les traits.');
      if (regles || av !== m) toastAction(dit, T('Garder mes traits'), () => { if (CTR.side === 'recto' && route() === 'centrage') R().rendMesure(av); }, 9000); else toast(dit);
    }
    rendDoux(); return ok;
  }
  const stLu = () => (typeof scanState !== 'undefined' && scanState && scanState.reste ? scanState : null);
  const enLecture = () => { const st = stLu(); return !!(st && (st.status === 'lecture' || st.status === 'ia')); };
  /* La carte trouvée par l'image pendant que son édition se vérifie (scan-photo.js, run.apercu ; 31/12/2026) : elle reste à l'écran
     jusqu'à ce que la réponse soit posée (luFichier), sans repasser par « ? ». */
  function apercu() {
    const st = stLu(), f = SC.files.recto; if (!f || CTR.key || SC.luFichier === f) return null;
    if (st && st.apercu && enLecture()) SC.ap = { f, key: st.apercu };
    return SC.ap && SC.ap.f === f && st ? BYKEY.get(SC.ap.key) || null : null;
  }
  const ROND = '<span class="scn-coche scn-verif" aria-hidden="true"></span>', VERIF = () => T('Vérification de l’édition…');
  function carte() {
    if (!imgOf('recto') || SC.busy === 'recto') return '';
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key), st = stLu();
    /* Une ligne par carte possible (23/12/2026 : « les suggestions arrivent en super grand », « donner la possibilité de
       zoomer ») : toucher la ligne choisit la carte, la loupe l'agrandit. */
    const ligne = x => `<div class="scn-prop"><button type="button" class="scn-prop-b" data-sc="pick" data-key="${esc(x.key)}"><span class="mc-art">${cimg(x)}</span><span class="scn-prop-t"><b>${esc(cardName(x))}</b><span class="small">${esc(setName(x.set))} · ${numScan(x)}${st && st.jumelles && st.results.indexOf(x) < st.editions ? ' · ' + T(x.f & 1 ? 'Holo' : 'Non holo') : ''}</span></span></button><button type="button" class="scn-prop-z" data-sc="zoom" data-key="${esc(x.key)}" aria-label="${esc(T('Agrandir'))} : ${esc(setName(x.set))} ${esc(numCode(x))}">${LOUPE}</button></div>`;
    const nb = xs => SC.toutes || xs.length <= 5 ? xs.length : 4, liste = xs => `<div class="scn-props">${xs.slice(0, nb(xs)).map(ligne).join('')}</div>`;
    const plus = xs => nb(xs) < xs.length ? `<button type="button" class="linkbtn mc-lien" data-sc="toutes">${T('Voir les {0} autres', xs.length - nb(xs))}</button>` : '';
    const chercher = `<input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div>`;
    const res = st && st.results ? st.results.filter(x => x && x.key && (!c || x.key !== c.key)).slice(0, 6) : [];
    if (c) {
      return `<div class="panel scn-carte"><div class="mc-row"><span class="mc-art">${cimg(c)}${COCHE}</span><div class="stack" style="gap:2px;min-width:0">
        <b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))}</span><span class="small scn-num">${esc(numImprime(c))}${cote(c) ? '\u00a0· ' + cote(c) : ''}</span>
        ${SC.cle ? `<button type="button" class="linkbtn mc-lien" data-sc="autre">${T('Ce n’est pas elle ?')}</button>` : ''}</div></div>
        ${!SC.autre && typeof ctrEx === 'function' ? `<div class="scn-ex">${ctrEx(c)}</div>` : ''}
        ${!SC.autre ? actions(c) : ''}
        ${SC.autre ? `<div class="stack" style="gap:10px;margin-top:12px">${res.length ? liste(res) + plus(res) : ''}${chercher}</div>` : ''}</div>`;
    }
    const ap = apercu();
    if (ap) return `<div class="panel scn-carte scn-ap"><div class="mc-row"><span class="mc-art">${cimg(ap)}${ROND}</span><div class="stack" style="gap:4px;min-width:0"><b>${esc(cardName(ap))}</b><span class="small" role="status">${VERIF()}</span></div></div></div>`;
    if (enLecture()) return `<div class="panel scn-carte scn-lect stack" style="gap:8px" role="status"><b>${T('Lecture de la carte…')}</b><div class="lect-scan">${window.lectJauge ? lectJauge() : ''}</div></div>`;
    if (SC.sans) return `<div class="panel scn-carte stack" style="gap:6px"><b>${T('Carte non choisie')}</b><span class="small">${T('L’analyse se fera sans la cote.')} <button type="button" class="linkbtn mc-lien" data-sc="choisir">${T('Choisir la carte')}</button></span></div>`;
    return `<div class="panel scn-carte stack" style="gap:10px"><div class="stack" style="gap:4px"><b>${T(res.length ? 'Laquelle est-ce ?' : 'Quelle carte ?')}</b><span class="small">${T(res.length ? 'Les plus probables d’abord. Touche la bonne carte.' : 'Carte pas reconnue : cherche-la par son nom ou son numéro.')}</span></div>
      ${res.length ? liste(res) : ''}${chercher}<div class="scn-liens">${plus(res)}<button type="button" class="linkbtn mc-lien" data-sc="sans">${T('Je ne la trouve pas')}</button></div></div>`;
  }

  const LOUPE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/></svg>';
  // La carte proposée en grand (même fenêtre que les autres photos agrandies ; appui long = loupe), à choisir d'ici
  function agrandir(key) {
    const c = typeof BYKEY !== 'undefined' && BYKEY.get(key), dlg = document.createElement('dialog'); if (!c) return;
    dlg.className = 'ph-view ctr-zv scn-pz';
    dlg.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${esc(T('Fermer'))}">${cimg(c, 'high')}</button><div class="ctr-zv-cap"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${numScan(c)}</span></div><button type="button" class="btn primary" data-sc="pick" data-key="${esc(key)}">${T('C’est elle')}</button></form>`;
    document.body.appendChild(dlg); dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.ph-view-in, [data-sc]')) dlg.close(); });
    dlg.showModal();
  }

  /* Téléphone (21/12/2026, maquette v4 validée) : entre le recto et le verso, la carte trouvée avec son nom, son set et
     « Ce n'est pas elle ? » ; dessous, seulement l'édition, la langue et les boutons. Pendant la lecture : la place de la carte
     (la loupe y passe) ; carte pas sûre : une carte « ? » (la liste des cartes possibles reste dessous). Ordinateur : caché. */
  // La cote de l'exemplaire, dès que la carte est reconnue (27/12/2026 : « on donne pas sa cote quand on scanne (on devrait ?) »)
  const cote = c => { const q = typeof ctrCote === 'function' ? ctrCote(c) : null; return q ? `<span class="scn-cote${SC.coteAtt === c.key ? ' att' : ''}">${T('Cote')} <b>${ownMoney(q.u)}</b></span>` : window.CallItVentes && CallItVentes.sansCote(c, CTR.first) ? `<span class="scn-cote">${CallItVentes.texte(c, { lang: CTR.lang, ed1: true })}</span>` : ''; };
  const COCHE = `<span class="scn-coche" aria-label="${esc(T('Validée'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12"/><path d="M7 12.4l3.3 3.3L17.2 8.6"/></svg></span>`;
  function milieu() {
    if (!imgOf('recto') || SC.busy === 'recto') return '';
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
    // 26/12/2026 (« un gros creux au-dessus de la carte ») : « Ce n'est pas elle ? » au-dessus, la 1re édition sous le nom
    /* 29/12/2026 (« dommage que le nom de la collection soit sur deux lignes », « ça fait bcp de texte en petit caractère ») :
       sous la carte, son nom seul ; le set, le numéro et la cote tiennent sur UNE ligne, sous les trois colonnes (toute la largeur),
       sans les codes (« OBF », « sv3 ») : le nom du set coupé par « … » s'il est très long. */
    if (c) { const ed = !SC.autre && typeof ctrEd1 === 'function' ? ctrEd1(c) : '', q = cote(c);
      return `<div class="scn-mid">${SC.cle ? `<button type="button" class="linkbtn mc-lien scn-mid-non" data-sc="autre">${T('Ce n’est pas elle ?')}</button>` : ''}<span class="scn-mid-art">${cimg(c)}${COCHE}</span><div class="scn-mid-nom"><b>${esc(cardName(c))}</b></div></div><div class="scn-leg"><span class="scn-leg-l"><span class="scn-leg-set">${esc(setName(c.set))}</span><span>\u00a0· ${esc(numImprime(c))}</span>${q ? `<span>\u00a0·\u00a0</span>${q}` : ''}</span>${ed ? `<div class="scn-mid-ed">${ed}</div>` : ''}</div>`; }
    const ap = apercu();
    if (ap) return `<div class="scn-mid"><span class="scn-mid-art">${cimg(ap)}${ROND}</span><div class="scn-mid-nom"><b>${esc(cardName(ap))}</b></div></div><div class="scn-leg"><span class="scn-leg-l" role="status">${VERIF()}</span></div>`;
    if (enLecture()) return `<div class="scn-mid"><span class="scn-mid-art scn-mid-vide"></span></div>`;
    return `<div class="scn-mid"><span class="scn-mid-art scn-mid-vide scn-mid-q" aria-hidden="true">?</span></div>`;
  }

  /* ---------- Photo d'une face ---------- */
  // La même photo que l'autre face (16/12/2026, Dracaufeu 30 ans : deux rectos à l'écran) : refusée, avec un mot
  const meme = (a, b) => !!(a && b && a.name === b.name && a.size === b.size && a.lastModified === b.lastModified);
  // « C'est le recto » : la photo prise pour un dos repart sur le recto, le verso redevient vide
  async function cestRecto() {
    const file = SC.dosVu; SC.dosVu = null; if (!file || SC.busy) return;
    face('recto'); const RR = R(); if (RR.oublier) RR.oublier('verso'); else delete CTR.faces.verso;
    SC.files.verso = null; if (SC.calOk) SC.calOk.verso = false; SC.aCaler.verso = false; if (SC.plusTard) SC.plusTard.verso = false;
    await charger('recto', file, true);
  }
  // Les deux faces sont retirées (avant un échange)
  async function vider() {
    const RR = R(); for (const k of ['verso', 'recto']) { face(k); if (RR.oublier) RR.oublier(k); else delete CTR.faces[k]; SC.files[k] = null; if (SC.calOk) SC.calOk[k] = false; SC.aCaler[k] = false; if (SC.plusTard) SC.plusTard[k] = false; }
    SC.dos = {}; SC.dosVu = null; SC.douteVerso = false;
  }
  // « Échanger » : le recto devient le verso et l'inverse
  async function echanger() {
    const a = SC.files.recto, b = SC.files.verso; if (!a || !b || SC.busy) return;
    const d = SC.dos || {}; await vider(); render();
    await charger('verso', a, true); SC.dos.verso = !!d.recto; await charger('recto', b, true); SC.dos.recto = !!d.verso; SC.douteVerso = GAME === 'pkm' && !!window.CallItDos && !d.recto; render();
  }
  // 20/12/2026 : « si j'essaie d'ajouter le verso pendant que le scan cherche le recto, ça ne fonctionne pas ». La
  // photo choisie pendant qu'une autre se met en place attend son tour au lieu d'être perdue.
  async function charger(f, file, sansDos) {
    if (!file) return;
    if (SC.busy) { SC.aSuivre = [f, file, sansDos]; suivre(); return; }
    await charger0(f, file, sansDos); suivre();
  }
  // Photo guidée (24/12/2026, photo-guidee.js) : la photo se prend toute seule, une face à la fois : dès le recto pris,
  // la carte se charge ; le verso s'ajoute ensuite, si on veut, depuis sa case (29/12/2026).
  const guidee = () => !!(window.CallItPhotoGuidee && CallItPhotoGuidee.dispo());
  function photo(f) {
    CallItPhotoGuidee.ouvrir({ face: f, recto: SC.files.recto, reste: () => route() === 'scanner', fini: file => charger(f, file) });
  }
  // « Analyser une carte » de la fenêtre du scan : la caméra s'ouvre dès que l'écran est là
  function photoDirecte(n) {
    if (!guidee()) return;
    if (route() === 'scanner' && app.querySelector('.scn-faces')) photo('recto'); else if ((n || 0) < 40) setTimeout(() => photoDirecte((n || 0) + 1), 50);
  }
  async function suivre() {
    if (SC.suit || !SC.aSuivre) return; SC.suit = true;
    try {
      for (let k = 0; k < 3 && SC.aSuivre; k++) {
        for (let w = 0; w < 400 && SC.busy; w++) await new Promise(r => setTimeout(r, 50));
        if (SC.busy || route() !== 'scanner') { SC.aSuivre = null; break; }
        const a = SC.aSuivre; SC.aSuivre = null; await charger0(a[0], a[1], a[2]);
      }
    } finally { SC.suit = false; }
  }
  /* 28/12/2026 (« pq tu peux pas remettre toi la carte droite directement ? », Mew-ex couchée, dessin pas reconnu) : la
     photo est lue dans les 4 sens ; seul le bon donne de vrais mots. Renvoie le nombre de quarts de tour à faire (0 : déjà droite),
     ou null si rien n'est sûr (on ne touche à rien). Mesuré sur 44 photos : dans le bon sens 13 lettres ou plus, dans un mauvais
     jamais plus d'une sur trois. ja : le lecteur japonais, plus lent (cartes japonaises et chinoises). */
  async function sensTexte(file, ja) {
    if (GAME === 'sport' || typeof getOcr !== 'function') return null; // sport : beaucoup de cartes sont imprimées en largeur
    const im = await charge(URL.createObjectURL(file)); URL.revokeObjectURL(im.src);
    const w = await (ja ? getOcrJa() : getOcr()), max = ja ? 1400 : 1100, mot = ja ? /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u : /^[\p{L}'’.,-]{3,}$/u;
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k), N = [0, 0, 0, 0];
    try {
      for (const n of [0, 1, 3, 2]) {
        const c = document.createElement('canvas'); c.width = n % 2 ? H : W; c.height = n % 2 ? W : H;
        const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.3)'; g.translate(c.width / 2, c.height / 2); g.rotate(n * Math.PI / 2); g.drawImage(im, -W / 2, -H / 2, W, H);
        await w.setParameters({ tessedit_pageseg_mode: '11' });
        N[n] = ((await w.recognize(c)).data.words || []).filter(x => x.confidence > 75 && mot.test(x.text)).reduce((s, x) => s + x.text.length, 0);
        if (N[n] >= 60) return n; // un mauvais sens n'a jamais passé 43
      }
    } finally { await w.setParameters({ tessedit_pageseg_mode: '6' }); }
    const b = N.indexOf(Math.max(...N)), autres = Math.max(...N.filter((_, i) => i !== b));
    return N[b] >= (ja ? 15 : 12) && N[b] >= 3 * autres ? b : null;
  }
  async function charger0(f, file, sansDos) {
    if (SC.busy || !file) return;
    // Photo d'un dos posée sur le recto (verso encore vide) : elle va au verso toute seule (17/12/2026, dos.js, sans IA).
    // Sous sa vignette, « C'est le recto » la remet à sa place.
    // 17/12/2026 : « un verso dans recto ? deux rectos ou deux versos ? ». Chaque photo est comparée au dos connu :
    // dos posé sur le recto → il va au verso (la photo qui s'y trouvait passe au recto) ; deux dos → refusé avec un mot ;
    // verso qui ne ressemble pas à un dos → un mot, sans bloquer (les dos japonais anciens ne sont pas reconnus).
    if (!sansDos && window.CallItDos) {
      SC.busy = f; render(); await souffle(); // la roue tourne pendant la comparaison (0,1 s environ sur téléphone)
      const dos = await CallItDos.face(file) === 'verso'; SC.busy = '';
      const o = f === 'recto' ? 'verso' : 'recto', autreDos = !!(imgOf(o) && SC.dos && SC.dos[o]);
      if (dos && autreDos) { render(); if (typeof toast === 'function') toast(T('Ce sont deux dos : choisis la photo de face.')); return; }
      if (dos && f === 'recto' && imgOf('verso')) { const face1 = SC.files.verso; await vider(); render(); await charger('verso', file, true); SC.dos.verso = true; if (face1) await charger('recto', face1, true); if (typeof toast === 'function') toast(T('Dos reconnu : les deux photos sont à leur place.')); return; }
      if (dos && f === 'recto') { f = 'verso'; SC.dosVu = file; }
      SC.dosLu = dos;
    } else SC.dosLu = !!(SC.dosVu && SC.dosVu === file);
    if (SC.dosVu && SC.dosVu !== file) SC.dosVu = null;
    const autre = f === 'recto' ? 'verso' : 'recto';
    if (meme(file, SC.files[autre]) && imgOf(autre)) { if (typeof toast === 'function') toast(T(f === 'verso' ? 'C’est la photo de l’avant : choisis celle du dos.' : 'C’est la photo de l’arrière : choisis celle de face.')); return; }
    SC.busy = f; face(f); render(); await souffle();
    // Une erreur du calage ne doit jamais laisser l'écran bloqué (boutons grisés)
    let res; try {
      // Carte photographiée couchée ou à l'envers : remise droite par l'outil commun (redresse.js chargerDroit), sauf si la personne l'a tournée
      if (f === 'recto' && SC.tourneeMain !== file && SC.droite !== file) { const x = await R().chargerDroit(file, { texte: z => sensTexte(z, false) }); res = x.res; file = x.file; if (x.su) SC.droite = file; }
      else res = await R().chargerAuto(file);
    } catch (er) { res = { ok: false, err: true }; }
    // Dos d'Europe (18/12/2026) : le cadre se pose sur le bord bleu du dos, même dans une sleeve (image du dos, redresse.js parDos)
    if (!res.err && f === 'verso' && R().parDos) { let o = false; try { o = await R().parDos(); } catch (er) { o = false; } if (o) res = { ok: true }; }
    // 21/12/2026 (« Dos non reconnu » sur un dos tout à fait normal) : sa photo est haute et la carte petite (un tiers
    // de la hauteur), sous la plus petite taille que dos.js cherche dans la photo entière. Une fois le contour trouvé, on
    // regarde la carte seule, remise droite : là elle remplit l'image.
    if (!res.err && f === 'verso' && !SC.dosLu && !sansDos && window.CallItDos && R().contour && R().warp) {
      try { const c = R().contour('verso') || (R().cadre && { q: R().cadre() }), src = (c && c.src) || URL.createObjectURL(file);
        if (c && c.q) { const im = await charge(src), w = await charge(R().warp(im, c.q, 0, 400)); if (CallItDos.estDos(w)) SC.dosLu = true; }
        if (!(c && c.src)) URL.revokeObjectURL(src); } catch (er) { /* on garde ce que la photo entière a dit */ }
    }
    SC.busy = '';
    if (res.err) { SC.gel = 0; render(); return; }
    SC.files[f] = file; (SC.dos = SC.dos || {})[f] = !!SC.dosLu; if (f === 'verso') SC.douteVerso = !SC.dosLu && !sansDos && GAME === 'pkm' && !!window.CallItDos; if (window.CallItEtape) CallItEtape('parcours/2-photo-' + f);
    // La lecture de la carte part une fois la photo en place : jamais pendant le calage (son render() refermait le calage et
    // la photo du recto était perdue, 30/11/2026). Coins pas trouvés : elle part au retour sur cet écran.
    // Coins pas trouvés : la photo est calée au mieux et marquée « à caler » ; la personne la cale juste avant ses traits
    // Le calage s'ouvre tout de suite sur la photo, cadre déjà posé (11/12/2026 : « on prend la photo, le calage se fait
    // et on ajuste », sans sortir puis revenir) ; « Valider » ramène ici. La lecture de la carte part au retour (SC.lireApres).
    SC.aCaler[f] = false; if (SC.plusTard) SC.plusTard[f] = false; (SC.calOk = SC.calOk || {})[f] = !!res.ok; if (f === 'recto') { SC.refCle = ''; SC.refVu = false; SC.approx = false; SC.carre = !!(res.ok && res.carre); }
    if (CTR.img && res.ok) CTR.okd.add(CTR.img);
    if (f === 'recto') SC.lireApres = file;
    if (SC.det.length) redevine();
    // 14/12/2026 : « pouvoir juste scanner une carte sans faire le centrage, si on veut juste l'ajouter à la collection ».
    // Recto d'une carte pas encore connue : la carte est lue tout de suite (calage automatique gardé), puis on choisit
    // « Ajouter à ma collection » ou « Mesurer le centrage » ; le calage s'ouvre seulement pour mesurer (SC.aCaler, voir calerAvant).
    // Carte déjà choisie (venue de sa fiche ou de « Tes plus belles cartes ») : on vient pour mesurer, le calage s'ouvre comme avant.
    // Verso ajouté sur cet écran : il reste ici aussi (16/12/2026 : « en ajoutant le verso, ça m'a mis directement sur
    // le centrage du verso ») ; son calage s'ouvre à son tour, après les traits du recto (calerAvant, centrage-verifier.js)
    if ((f === 'recto' && !SC.fixe) || (f === 'verso' && route() === 'scanner')) { SC.aCaler[f] = true; SC.plusTard = Object.assign(SC.plusTard || {}, { [f]: true }); render(); return; }
    if (f === 'recto' && !res.ok && CTR.key) await calerParRef(); // carte déjà connue (venue de sa fiche) : son dessin cale la photo
    if (res.ok || res.aCaler) { for (let k = 0; k < 40 && !(R().recaler && R().recaler()); k++) await new Promise(r => setTimeout(r, 25)); }
    // 13/12/2026 : « on limite les sorties d'écran » : après « Valider », la carte se remet à plat puis on passe tout
    // de suite aux bordures de cette face, sans repasser par le Scanner (SC.direct, lu au retour du calage dans render)
    SC.direct = f; if (R().vientDeValider) R().vientDeValider();
    SC.gel = 0; ouvrirCalage();
  }
  // Le calage est l'écran de #/analyse (redresse.js) ; en revenant de lui, render() nous ramène ici
  function ouvrirCalage() { SC.recal = CTR.side; location.hash = '#/analyse' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); }
  async function recaler(f) {
    if (SC.busy) return; face(f); SC.aCaler[f] = false; if (SC.plusTard) SC.plusTard[f] = false;
    // Le calage gardé de cette face revient en un instant (redresse.js) : on l'attend avant d'ouvrir l'écran
    for (let k = 0; k < 40 && !(R().recaler && R().recaler()); k++) await new Promise(r => setTimeout(r, 25));
    // 20/12/2026 : « avant on validait le contour et direct ça posait les traits du centrage, on voyait la carte être
    // redressée ». « Valider » mène tout droit aux traits de cette face (la carte vole et se met à plat), comme après une photo ;
    // « Annuler » ou le retour ramènent ici.
    // Comme « Mesurer le centrage » : les traits de l'autre face photographiée s'affichent à leur tour, à confirmer
    if (R().ouvert && R().ouvert()) { FACES.forEach(x => { const i = imgOf(x); if (i && x !== f) CTR.okd.delete(i); }); SC.direct = f; if (R().vientDeValider) R().vientDeValider(); ouvrirCalage(); }
  }

  // « Traits » : l'écran de la mesure, traits à glisser (demandé le 29/11/2026 : sur une full art, impossible de
  // les placer, ils étaient validés tout seuls). « Valider les contours » ramène ici.
  async function traits(f) {
    if (SC.busy) return; face(f);
    for (let k = 0; k < 40 && !(CTR.side === f && CTR.img && CTR.L); k++) await new Promise(r => setTimeout(r, 25));
    if (!CTR.img) return;
    CTR.okd.delete(CTR.img); SC.traits = CTR.img; location.hash = '#/centrage';
  }
  /* « Tourner ». Carte repérée : son contour la montre déjà debout, il ne manque qu'un demi-tour. Carte pas repérée (Mew-ex
     couchée, 28/12/2026) : la photo entière tourne d'un quart de tour, puis elle est lue à nouveau. */
  async function tourner(f) {
    if (SC.busy) return; const c0 = R().contour && R().contour(f), file = SC.files[f];
    if (file && c0 && !c0.main && !(SC.calOk || {})[f] && (f === 'verso' || etatContour(f) !== 'sur') && window.CallItEmpreinte && CallItEmpreinte.quart) {
      SC.busy = f; render(); const t = await CallItEmpreinte.quart(file).catch(() => null); SC.busy = '';
      if (t && SC.files[f] === file) { SC.tourneeMain = t; return charger(f, t, true); } // tournée par la personne : l'appli ne la retourne plus
      render(); return;
    }
    face(f);
    for (let k = 0; k < 40 && !(R().recaler && CTR.side === f && CTR.img); k++) await new Promise(r => setTimeout(r, 25));
    SC.busy = f; render(); await souffle();
    await new Promise(r => { if (!(R().retourner && R().retourner(r))) r(); });
    SC.busy = ''; if (CTR.img) CTR.okd.add(CTR.img); render();
  }

  /* ---------- Détails : tels quels, 2 000 px au plus, une vignette ; la face se devine aux couleurs ---------- */
  const charge = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
  const lire = file => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
  // Teintes d'une image (24 teintes + sombre + gris), sur la carte seule quand ses bords sont connus (06/12/2026 :
  // « on n'est pas censé reconnaître le verso avec tout le bleu et la Pokéball ? ». L'ancienne comparaison en cases RVB, sur toute
  // la photo avec la table ou le boîtier, donnait des écarts proches de 0 ; en teintes et sur la carte seule, mesuré sur le Gengar
  // gradé : coins et bord du verso +0,12 à +0,43, recto −0,10 à −0,33, un seul coin du recto à 0).
  function teintes(im, L) {
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
    let x = 0, y = 0, w = W, h = H;
    if (L && L[3] > L[0] && L[7] > L[4]) { x = L[0] / 100 * W; y = L[4] / 100 * H; w = (L[3] - L[0]) / 100 * W; h = (L[7] - L[4]) / 100 * H; }
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, w, h, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data, t = new Float32Array(26);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn;
      if (mx < 0.12) { t[24]++; continue; } if (dl / mx < 0.08) { t[25]++; continue; }
      let hu = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; hu = (hu * 60 + 360) % 360;
      t[Math.floor(hu / 15) % 24]++;
    }
    for (let i = 0; i < 26; i++) t[i] /= 4096;
    return t;
  }
  const commun = (a, b) => { let s = 0; for (let i = 0; i < 24; i++) s += Math.min(a[i], b[i]); return s; };
  const bordsDe = f => (f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L) || null;
  // Écart (verso − recto) : proche de 0 = on ne sait pas
  async function ecart(im) {
    const [ir, iv] = await Promise.all([charge(imgOf('recto')), charge(imgOf('verso'))]), h = teintes(im);
    return commun(h, teintes(iv, bordsDe('verso'))) - commun(h, teintes(ir, bordsDe('recto')));
  }

  // Type deviné : la carte entière sur la photo = sous la lampe (2 au plus par face), sinon un gros plan. La personne peut changer.
  async function devineType(c, f) {
    // Carte entière = contour trouvé, loin des bords de la photo et au format d'une carte (17/12/2026 : les gros plans des coins
    // d'un Dracaufeu, carte coupée par le bord, passaient pour des photos « sous la lampe »)
    let entiere = false; try { const d = await R().carteDe(c); if (d.ok && !d.coupee && !d.approx) { const xs = d.q.map(p => p[0]), ys = d.q.map(p => p[1]), W = c.naturalWidth || c.width, H = c.naturalHeight || c.height;
      const loin = Math.min(...xs) > 0.015 && Math.max(...xs) < 0.985 && Math.min(...ys) > 0.015 && Math.max(...ys) < 0.985, l = Math.hypot((d.q[1][0] - d.q[0][0]) * W, (d.q[1][1] - d.q[0][1]) * H), h = Math.hypot((d.q[3][0] - d.q[0][0]) * W, (d.q[3][1] - d.q[0][1]) * H), r = Math.min(l, h) / Math.max(l, h || 1);
      entiere = loin && r > 0.62 && r < 0.82; } } catch (e) { entiere = false; }
    return entiere && SC.det.filter(x => x.type === 'lampe' && x.face === f).length < 2 ? 'lampe' : 'gros';
  }
  async function ajouter(files) {
    if (SC.busy) return;
    const place = MAXD - SC.det.length; if (place <= 0) { toast(T('Tu as déjà 6 détails : c’est le maximum.')); return; }
    const liste = [...files].slice(0, place); let rate = 0;
    const solde = window.CallItCredits && CallItCredits.statut().catch(() => null); // le prix de l'analyse, ou « Offerte », se demande pendant la lecture des photos
    SC.busy = 'det'; render(); await souffle(); await ECART.finie(); // le bloc s'ouvre en douceur, puis la photo se lit
    for (const file of liste) {
      try {
        const im = await charge(await lire(file)), W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1, 2000 / Math.max(W, H));
        const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const th = document.createElement('canvas'); th.width = 120; th.height = 120;
        const s2 = Math.max(120 / c.width, 120 / c.height); th.getContext('2d').drawImage(c, (120 - c.width * s2) / 2, (120 - c.height * s2) / 2, c.width * s2, c.height * s2);
        // Face trouvée toute seule (17/12/2026 : « il peut pas retrouver lui-même ? ») : un dos reconnu (dos.js, carte
        // entière sur la photo) = verso sûr ; sinon les couleurs comparées au recto et au verso. Pas sûr : le gros plan part avec
        // les deux faces et l'analyse écarte celle qui ne va pas, sans rien demander.
        const v = !!(imgOf('verso') && imgOf('recto')), dos = v && window.CallItDos && CallItDos.estDos(c);
        const url = c.toDataURL('image/jpeg', 0.9); R().vientDe(url, file); const e = dos ? 1 : v ? await ecart(c).catch(() => 0) : -1, f = e > 0 ? 'verso' : 'recto', im2 = await charge(url);
        SC.det.push({ id: 'd' + (++NUM), url, th: th.toDataURL('image/jpeg', 0.85), face: f, deux: !dos && e !== -1 && Math.abs(e) < 0.08, type: await devineType(im2, f) });
      } catch (e) { rate++; }
    }
    SC.busy = ''; render();
    const dit = prixLes(); if (solde) solde.then(() => { if (route() === 'scanner' && prixLes() !== dit) render(); });
    const go = app.querySelector('.scn-det-go'); if (go) go.scrollIntoView({ block: 'nearest', behavior: calmMotion() ? 'auto' : 'smooth' }); // petit téléphone : « Analyser » arrive sous le menu du bas
    if (rate) toast(T('Cette photo ne s’ouvre pas. Reprends-la, ou choisis une photo JPEG ou PNG.'));
    if (files.length > liste.length) toast(T('Tu as déjà 6 détails : c’est le maximum.'));
  }
  // Un détail touché : en grand, sa face (recto ou verso), son type (gros plan ou sous la lampe) et « Retirer ».
  // En « Zoom », on montre ce qui part vraiment à l'analyse (01/12/2026 : « il coupe mal, je sais même pas ce qu'il
  // garde ») : le contour de la carte trouvé sur la photo, à corriger au doigt, et ses 4 coins tels qu'envoyés. Pas de carte
  // entière : la photo part telle quelle. x.q : contour (fractions de la photo), null = la photo telle quelle.
  // « Où ? » d'un gros plan (accord du 01/12/2026) : l'IA sait quelle zone regarder ; la même liste dans live.js (OU_TXT)
  const OU = [['hg', 'Coin haut gauche'], ['hd', 'Coin haut droit'], ['bg', 'Coin bas gauche'], ['bd', 'Coin bas droit'], ['bord', 'Un bord'], ['surface', 'La surface']];
  function voir(i) {
    const x = SC.det[i]; if (!x) return;
    const deux = !!imgOf('verso'), dlg = document.createElement('dialog'); dlg.className = 'ph-view ctr-zv scn-dv';
    const IA = () => window.CallItIA && CallItIA.carteGros;
    let apercu = null, calc = 0;
    const majApercu = async () => { if (!IA()) return; const n = ++calc; const C = x.q === null ? null : await CallItIA.carteGros(x.url, x.q);
      if (n !== calc) return; if (x.q === undefined) x.q = C ? C.q : null; apercu = C; draw(); };
    const quad = () => { if (!x.q) return ''; const P = R().traceCarte(x.q.map(([a, b]) => [a * 100, b * 100]));
      return `<svg class="scn-gq-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${P}"/></svg>${x.q.map(([a, b], k) => `<span class="scn-gq-pt" data-pt="${k}" style="left:${a * 100}%;top:${b * 100}%"></span>`).join('')}`; };
    const zoomHtml = () => {
      if (x.q === undefined) return `<span class="small">${T('Recherche de la carte sur la photo…')}</span>`;
      if (!x.q) return `<span>${T('Gros plan : la photo part telle quelle. Où est-ce sur la carte ?')}</span><span class="scn-ou" role="group">${OU.map(([k, l]) => `<button type="button" class="chip${x.ou === k ? ' on' : ''}" data-scf-ou="${k}" aria-pressed="${x.ou === k}">${T(l)}</button>`).join('')}</span><button type="button" class="linkbtn" data-scf-q="placer">${T('C’est la carte entière : placer le contour')}</button>`;
      return `<span>${T('Ce qui part à l’analyse : la carte et ses 4 coins de près. Déplace les ronds si le contour est faux.')}</span>
        <span class="scn-gq-coins">${apercu ? apercu.coins.map(z => `<img src="${z}" alt="">`).join('') : '<span class="lum-spin" aria-hidden="true"></span>'}</span>
        <button type="button" class="linkbtn" data-scf-q="non">${T('Ce n’est pas la carte entière')}</button>`;
    };
    const draw = () => { const gros = x.type === 'gros';
      dlg.innerHTML = `<form method="dialog">${gros ? `<div class="scn-gq"><img class="lum-gros-img" src="${x.url}" alt="">${quad()}</div>` : `<button class="ph-view-in" aria-label="${esc(T('Fermer'))}"><img class="lum-gros-img" src="${x.url}" alt=""></button>`}<div class="ctr-zv-cap scn-cap"><b>${T('Détail {0}', i + 1)}</b>
      ${deux && x.deux && x.type === 'lampe' ? `<span class="face" role="group" aria-label="${esc(T('Face de la carte'))}">${FACES.map(f => `<button type="button" data-scf-face="${f}" aria-pressed="${x.face === f}">${T(f === 'recto' ? 'Avant' : 'Arrière')}</button>`).join('')}</span>` : ''}

      ${gros ? zoomHtml() : ''}
      <span class="scn-dv-acts"><button type="button" class="linkbtn" data-retirer="1">${T('Retirer')}</button>${gros ? `<button type="button" class="linkbtn" data-fermer="1">${T('Fermer')}</button>` : ''}</span></div></form>`; };
    draw(); document.body.appendChild(dlg); dlg.addEventListener('close', () => { calc++; dlg.remove(); render(); });
    if (x.type === 'gros') majApercu();
    // Un rond du contour déplacé au doigt : le contour suit, les 4 coins envoyés sont recalculés au lâcher
    let tire = -1;
    dlg.addEventListener('pointerdown', e => { const pt = e.target.closest('[data-pt]'); if (!pt || !x.q) return; e.preventDefault(); tire = +pt.dataset.pt; pt.setPointerCapture && pt.setPointerCapture(e.pointerId); });
    dlg.addEventListener('pointermove', e => { if (tire < 0) return; const box = dlg.querySelector('.scn-gq img').getBoundingClientRect();
      x.q[tire] = [Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (e.clientY - box.top) / box.height))];
      const pt = dlg.querySelector(`[data-pt="${tire}"]`); if (pt) { pt.style.left = x.q[tire][0] * 100 + '%'; pt.style.top = x.q[tire][1] * 100 + '%'; }
      const pg = dlg.querySelector('.scn-gq-svg path'); if (pg) pg.setAttribute('d', R().traceCarte(x.q.map(([a, b]) => [a * 100, b * 100]))); });
    const lache = () => { if (tire < 0) return; tire = -1; x.choisi = true; x.id = 'd' + (++NUM); /* contour changé : la photo sera relue */ apercu = null; draw(); majApercu(); };
    dlg.addEventListener('pointerup', lache); dlg.addEventListener('pointercancel', lache);
    dlg.addEventListener('click', e => {
      const fb = e.target.closest('[data-scf-face]');
      if (fb) { e.preventDefault(); x.face = fb.dataset.scfFace; x.faceChoisie = true; x.deux = false; draw(); return; }
      const ob = e.target.closest('[data-scf-ou]');
      if (ob) { e.preventDefault(); x.ou = x.ou === ob.dataset.scfOu ? '' : ob.dataset.scfOu; x.id = 'd' + (++NUM); draw(); return; }
      const qb = e.target.closest('[data-scf-q]');
      if (qb) { e.preventDefault(); x.id = 'd' + (++NUM); x.q = qb.dataset.scfQ === 'non' ? null : [[0.12, 0.1], [0.88, 0.1], [0.88, 0.9], [0.12, 0.9]]; apercu = null; draw(); majApercu(); return; }
      if (e.target.closest('[data-retirer]')) { e.preventDefault(); SC.det.splice(i, 1); dlg.close(); return; }
      if (e.target.closest('[data-fermer]')) { e.preventDefault(); dlg.close(); return; }
      if (e.target.closest('.ph-view-in') || e.target === dlg) dlg.close();
    });
    dlg.showModal();
  }

  /* ---------- Le bouton ---------- */
  // Les détails de chaque face (sans verso, tous avec le recto)
  const parFace = () => { const v = !!imgOf('verso'), o = { recto: [], verso: [] }; SC.det.forEach(x => { if (v && x.deux && x.type === 'gros') { o.recto.push(x); o.verso.push(x); } else o[v ? x.face : 'recto'].push(x); }); return o; };
  const iaOk = () => !!(window.CallItIA && CallItIA.ready());
  // Les détails déjà lus avec la face, et ceux qui ne le sont pas encore (rien de nouveau : on montre le résultat sans relancer)
  const lus = f => { const L = window.CallItLumiere && CallItLumiere.etat(f), d = L && L.fait; return new Set(d ? d.ids.split('-') : []); };
  const nouveaux = (o, f) => { const l = lus(f); return imgOf(f) ? o[f].filter(x => !l.has(x.id)) : []; };
  // Toutes les photos partent (17/12/2026 : 4 photos ajoutées, « 2 photos » lues) : avant, au-delà de 2 photos
  // « Angles » par face, les suivantes étaient laissées de côté ; elles partent maintenant comme des gros plans (preparer).
  const trie = l => [...l.filter(x => x.type === 'lampe'), ...l.filter(x => x.type !== 'lampe')];
  // Toutes les faces photographiées ont leur analyse (on arrive du résultat, par « Analyse poussée »)
  const analysee = () => !!imgOf('recto') && FACES.every(f => !imgOf(f) || ctrLue(f));
  function aRelancer() { const o = parFace(); return FACES.filter(f => imgOf(f) && (!ctrLue(f) || nouveaux(o, f).length)); }
  // La carte : reconnue sur la photo du recto (lecture gratuite, sur l'appareil), sauf si elle est déjà connue (fiche de la carte).
  // Sûre : elle devient la carte de « Ma carte ». Pas sûre : « Ma carte » montre les cartes possibles, à toucher. Rien n'entre tout seul
  // dans la collection (14/12/2026 : « pouvoir juste l'ajouter à la collection, sans faire le centrage ») : c'est le bouton « Ajouter ».
  async function reconnaitre(fichier) {
    if (CTR.key) { if (window.CallItEtape) CallItEtape('parcours/4-carte-deja-choisie'); return; }
    // La lecture partie du Scanner n'est pas finie : on l'attend, sans la recommencer (26/12/2026)
    if (SC.lectP && enLecture() && SC.files.recto === fichier) { await SC.lectP; if (window.CallItEtape) CallItEtape(CTR.key ? 'parcours/4-carte-reconnue' : 'parcours/4-carte-pas-reconnue'); if (route() === 'ma-carte') render(); return; }
    if (typeof runScan !== 'function') return;
    // Photo déjà lue sur cet écran, sans carte sûre : ses propositions restent, on ne la relit pas (10 s de plus pour rien, 28/12/2026)
    if (!(SC.luFichier === fichier && stLu() && stLu().status === 'fini')) await runScan(fichier, { reste: true });
    const st = typeof scanState !== 'undefined' ? scanState : null;
    if (window.CallItEtape) CallItEtape(st && st.sure && st.results && st.results[0] ? 'parcours/4-carte-reconnue' : 'parcours/4-carte-pas-reconnue');
    if (st && st.sure && st.results && st.results[0] && !CTR.key) { CTR.key = st.results[0].key; edition1(st); render(); }
  }
  /* Parcours voulu le 30/11/2026 : les photos (recto, verso, détails), puis le centrage (traits à vérifier,
     explication du calcul), puis au choix « Partager mon centrage » ou « Lancer l'analyse » (page à partager). */
  /* « Centrage » touché avant la fin de la comparaison avec l'image de la carte, bords pas trouvés sur la photo : elle passe tout de
     suite et le bouton tourne, puis les traits s'ouvrent sur le bon contour, au lieu de faire placer les coins. Bords trouvés : elle
     se fait sur l'écran du centrage (contourMesure). Faux : l'écran a changé pendant ce temps. */
  async function contourVite() {
    const file = SC.files.recto; if (!SC.refP || (SC.calOk || {}).recto || route() !== 'scanner') return true;
    SC.attend = true; render(); SC.refVite(); await Promise.race([SC.refP, new Promise(r => setTimeout(r, 4000))]);
    SC.attend = false; return route() === 'scanner' && SC.files.recto === file;
  }
  async function mesurer(f0 = 'recto') { // f0 : la face dont on a touché « Centrage », ses traits passent en premier
    if (SC.busy || SC.attend || !imgOf('recto') || !(await contourVite())) return;
    SC.suite = ''; SC.choix = false; if (window.CallItEtape) CallItEtape('parcours/3-mesurer-le-centrage');
    // Les traits s'affichent toujours, même pour une face déjà vérifiée ou analysée (08/12/2026) : déjà en place, « C'est bon » suffit
    FACES.forEach(f => { const i = imgOf(f); if (i) CTR.okd.delete(i); });
    CTR.scan = true; const f1 = imgOf(f0) ? f0 : 'recto'; face(f1); await calerAvant(f1); location.hash = '#/centrage' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '');
  }
  // Centrage déjà mesuré, puis « Choisir la carte » depuis « Ton centrage » : la carte choisie, on y retourne, mesure gardée
  function choisirCarte() { SC.choix = true; SC.sans = false; location.hash = '#/scanner'; }
  function retourCentrage() {
    if (!SC.choix || !CTR.key) return false;
    SC.choix = false; langueChoisie(); location.hash = '#/centrage?carte=' + encodeURIComponent(CTR.key); setTimeout(() => contourMesure().catch(() => {}), 300); return true;
  }
  // Une face « à caler » : « Cadrer la carte » s'ouvre avant ses traits ; « Valider » mène tout droit aux traits (#/centrage)
  // Le calage gardé de la face revient un instant après le changement de face (redresse.js) : on l'attend
  async function calerAvant(f) {
    if (!SC.aCaler[f] || !R().recaler) return false;
    // 18/12/2026 (« j'ai mis l'avant et l'arrière, pourquoi il me fait repasser par l'arrière ? ») : carte trouvée à coup
    // sûr sur cette face (bords nets, ou image de la carte ou du dos) : pas de « Valider » sur un cadre déjà juste, on passe aux
    // traits, qui restent à confirmer. « Recadrer » sous la vignette et sur l'écran des traits reste là pour corriger.
    // Contour douteux (coins carrés) que l'image de la carte n'a pas encore vérifié : « Cadrer la carte » s'ouvre (26/12/2026)
    if ((SC.calOk || {})[f] && !(f === 'recto' && SC.carre && !SC.refVu)) { SC.aCaler[f] = false; if (SC.plusTard) SC.plusTard[f] = false; return false; }
    for (let k = 0; k < 60; k++) { if (CTR.side === f && R().recaler()) { SC.aCaler[f] = false; if (SC.plusTard) SC.plusTard[f] = false; return true; } await new Promise(r => setTimeout(r, 25)); }
    return false;
  }
  // Traits d'une face : validés, ou déjà lus par l'analyse que l'on refait (« Autre photo » de l'arrière : l'avant ne se redemande pas)
  const valide = f => CTR.okd.has(imgOf(f)) || (SC.suite === 'analyse' && ctrLue(f));
  // Les traits de toutes les faces photographiées sont validés et l'analyse avait été demandée au Scanner : elle démarre
  const suiteVient = () => SC.suite === 'analyse' && !!CTR.scan && FACES.every(f => !imgOf(f) || valide(f));
  function suiteAnalyse() {
    if (!suiteVient()) return false;
    SC.suite = ''; scanner(); return true;
  }
  async function scanner() {
    if (SC.busy || !imgOf('recto')) return;
    // Une photo pas encore calée ne part pas à l'analyse : d'abord caler puis vérifier les traits, à la suite
    // 18/12/2026 (validé sur vidéo) : « Lancer l'analyse » se souvient de ce qu'on a demandé. Après le calage et
    // les traits des faces photographiées, l'analyse démarre toute seule, sans retoucher « Lancer l'analyse » sur « Ton
    // centrage » (avant : 6 touchers dont deux fois le même bouton). « Mesurer le centrage » garde son parcours.
    // Traits déjà vérifiés par la personne sur cette photo (CTR.vu) : rien à recaler, on ne les redemande pas (20/12/2026)
    FACES.forEach(f => { const i = imgOf(f); if (i && CTR.vu && CTR.vu.has(i)) SC.aCaler[f] = false; });
    if (FACES.some(f => SC.aCaler[f] && imgOf(f))) { await mesurer(); SC.suite = 'analyse'; return; }
    FACES.forEach(f => { const i = imgOf(f); if (i) CTR.okd.add(i); });
    if (window.CallItEtape) CallItEtape('parcours/4-lancer-l-analyse'); if (window.CallItDepart) CallItDepart.marque('mesure');
    const fichier = SC.files.recto || photoEnFile(imgOf('recto'));
    const aMaCarte = () => { CTR.mode = 'scanner'; face('recto'); location.hash = '#/ma-carte' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); };
    // Sans compte : la carte, sa cote et le centrage ; l'état se propose sur « Ma carte »
    if (!iaOk()) { aMaCarte(); reconnaitre(fichier); return; }
    // Déjà analysée (« Voir le résultat ») : la page de l'Analyse complète, comme à la fin d'une analyse
    if (!aRelancer().length) { SC.versAnalyse = true; aMaCarte(); reconnaitre(fichier); return; }
    // La carte est déjà analysée et des détails nouveaux arrivent : l'Analyse poussée ne lit qu'eux (lumiere.js)
    if (analysee() && window.CallItLumiere) { await preparer(); if (!CTR.img) face('recto'); CallItLumiere.analyser(lot()); return; }
    // L'écran d'attente s'ouvre tout de suite, par-dessus (17/12/2026) : la préparation (photos sous la lampe) et le passage
    // à « Ma carte » se font derrière lui, sans rien de figé ni de page qui semble se recharger.
    const Lde = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L;
    if (window.CallItAttente && CallItAttente.annule) CallItAttente.ouvrir({ pre: true, devant: 'recto', faces: Object.fromEntries(FACES.filter(f => imgOf(f)).map(f => [f, { img: imgOf(f), L: Lde(f) }])) });
    if (window.CallItAttente && CallItAttente.parti) await CallItAttente.parti(); // la carte s'envole d'abord, sans à-coup (23/12/2026)
    await preparer();
    reconnaitre(fichier);
    const arrive = new Promise(r => { window.addEventListener('hashchange', r, { once: true }); setTimeout(r, 400); });
    SC.lance = true; aMaCarte(); await arrive; SC.lance = false;
    analyser();
  }
  // Photos sous la lampe : recalées sur la photo à plat de leur face (lumiere.js) ; carte pas retrouvée = gros plan
  // Face de chaque détail redevinée dès que le recto et le verso sont là (06/12/2026 : les pastilles restaient « R » jusqu'au
  // lancement). Choisie par la personne : on garde. Pas sûr : « R·V », le détail partira avec les deux faces.
  async function redevine() {
    for (const x of SC.det) { x.deux = false; if (!imgOf('verso') || !imgOf('recto') || x.faceChoisie) continue;
      try { const im = await charge(x.url); if (window.CallItDos && CallItDos.estDos(im)) { x.face = 'verso'; continue; } const e = await ecart(im); x.face = e > 0 ? 'verso' : 'recto'; x.deux = Math.abs(e) < 0.08; } catch (e) { x.deux = true; } }
  }
  /* La place d'un zoom sur la carte, trouvée par son dessin (zooms.js, sans IA) : elle dit aussi de quelle face il s'agit.
     Introuvable (trop près, trop flou) : x.pose reste vide et le zoom part comme avant. x.pose sert tant que les contours ne bougent pas. */
  async function placer(x) {
    const Z = window.CallItZooms; if (!Z) return; const garde = x.pose && imgOf(x.pose.face) === x.pose.img && String(bordsDe(x.pose.face)) === String(x.pose.L);
    if (garde && (!x.faceChoisie || x.pose.face === x.face)) return;
    x.pose = null; const im = await charge(x.url);
    for (const f of x.faceChoisie ? [x.face] : [x.face, x.face === 'recto' ? 'verso' : 'recto']) {
      const src = imgOf(f), L = bordsDe(f); if (!src || !L) continue;
      try { const r = Z.placer(im, Z.decoupe(await charge(src), L)); if (r) { x.pose = { face: f, img: src, L: L.slice(), h: r.h, box: r.box }; x.face = f; x.deux = false; return; } } catch (e) { /* sans place */ }
      await souffle();
    }
  }
  async function preparer() {
    SC.busy = 'prep'; render(); await souffle();
    // La face de chaque détail est redevinée au lancement, avec le recto et le verso enfin là (05/12/2026, Mew blanchi :
    // 4 coins du verso ajoutés avant le verso étaient restés « R » et partaient avec le recto). Choisie par la personne : on garde.
    // Pas sûr (écart sous 0,08 en teintes) : le détail part avec les deux faces, l'IA écarte celui
    // qui montre l'autre face (consigne BORDS_GROS).
    await redevine();
    for (const x of SC.det) if (x.type === 'gros') { await placer(x); await souffle(); }
    const o = parFace(), prep = SC.prep = { recto: { p: [], g: [] }, verso: { p: [], g: [] } };
    for (const f of FACES) for (const x of trie(o[f])) {
      if (x.type === 'lampe' && prep[f].p.length < 2 && window.CallItLumiere && CallItLumiere.lampe) {
        if (!x.al || x.alPour !== imgOf(f)) { x.al = null; try { const a = await CallItLumiere.lampe(x.url, f); if (a) { a.id = x.id; x.al = a; x.alPour = imgOf(f); } } catch (e) { x.al = null; } }
        // Devinée « Angles » mais prise sans lampe sur le côté (lumière de face) : c'est une autre photo de la carte, lue comme un
        // gros plan, ses coins de près (01/12/2026 : « les coins sur une autre photo » ne comptaient pas). Choisie par la personne : on garde.
        if (x.al && x.al.msg === 'cote' && !x.choisi) { x.type = 'gros'; x.al = null; await placer(x); prep[x.face].g.push(x); continue; }
        if (x.al) { prep[f].p.push(x.al); continue; }
      }
      if (x.type === 'lampe') await placer(x); // 3e photo de la carte entière, ou pas redressée : posée comme un zoom
      prep[x.pose ? x.face : f].g.push(x);
    }
    SC.busy = '';
  }
  // Les détails qui partent avec leur face, pour ctrIaRun : « lu », déjà lu avec elle ; oubli, une photo lue a été retirée depuis
  function lot() {
    const prep = SC.prep, V = Object.fromEntries(FACES.map(f => [f, lus(f)])), par = fn => Object.fromEntries(FACES.map(f => [f, fn(f)])), lu = (f, x) => V[f].has(x.id);
    return {
      gros: par(f => prep[f].g.map(x => ({ url: x.url, q: x.q, ou: x.ou, pose: x.pose, lu: lu(f, x) }))),
      lum: par(f => prep[f].p.map(x => ({ url: x.al, lu: lu(f, x) }))),
      oubli: par(f => [...V[f]].some(id => ![...prep[f].p, ...prep[f].g].some(x => x.id === id))),
      // Les détails lus deviennent les gros plans de l'Analyse poussée : « Gros plan » à côté de « À plat » en touchant un défaut
      fin: (j, r) => {
        const L = window.CallItLumiere, P = prep[j.f]; if (!L || !(P.p.length + P.g.length) || !r || !r.j || r.err) return;
        const d = L.etat(j.f); if (d.img !== j.img) return;
        const gp = Array.isArray(r.j.gros_plans) ? r.j.gros_plans.filter(g => g && typeof g === 'object') : [];
        d.p = { 1: P.p[0], 2: P.p[1] };
        d.g = P.g.map((x, i) => { const g = gp.find(z => +z.n === i + 1); return { id: x.id, url: x.url, q: x.q, lieu: x.ou, pose: x.pose, ou: g && g.ou ? String(g.ou).slice(0, 60) : '', box: g && isFinite(g.x) && isFinite(g.y) && isFinite(g.l) ? { x: +g.x, y: +g.y, l: +g.l, h: isFinite(g.h) ? +g.h : +g.l * 88 / 63 } : null }; });
        d.fait = { j: r.j, ids: [...P.p, ...d.g].map(x => x.id).join('-'), avant: null, apres: null, lum: r.lum || 0, gros: r.gros || 0, at: Date.now() };
      },
    };
  }
  // L'Analyse complète (coins, bords, surface) des photos du Scanner ; le résultat s'affiche sur « Ma carte »
  async function analyser() {
    if (!iaOk() || !imgOf('recto')) return;
    if (!SC.prep) await preparer();
    face('recto');
    // Fin de l'analyse : on mène tout droit à la page de l'Analyse complète (ma-carte.js), « Ma carte » reste au retour
    SC.versAnalyse = true;
    const run = ctrIaRun(lot());
    // L'analyse n'a pas eu lieu (déjà faite, refusée…) : l'écran ouvert d'avance se referme
    Promise.resolve(run).finally(() => { if (window.CallItAttente && CallItAttente.annule) CallItAttente.annule(); });
  }

  /* ---------- Les étapes, et la prochaine chose à faire ---------- */
  function prochaine() {
    if (SC.recal) return T('Place le cadre sur les quatre coins de la carte, puis Valider.');
    return ''; // écran des photos : les boutons suffisent (26/12/2026 : « enlève ce texte inutile »), et rien ne se décale quand la phrase change
  }
  /* Trois étapes nommées au lieu du pourcentage (04/12/2026, centrage simplifié, maquette apercus/centrage-intuitif) :
     Photos, Centrage, Résultat ; la prochaine chose à faire reste écrite dessous sur cet écran et pendant le calage. */
  function etapes(n, aide) {
    if (CTR.lien || CTR.repris) return ''; // photo d'un lien partagé : pas d'étapes (30/12/2026 : « pq c'est écrit aussi foto et risultato ? »)
    const nom = ['Photos', 'Centrage', 'Résultat'];
    return `<div class="scn-prog scn-etapes" role="list" aria-label="${esc(T('Étapes'))}"><div class="scn-et">${nom.map((x, i) => `<span role="listitem" class="${i < n ? 'fait' : i === n ? 'on' : ''}"${i === n ? ' aria-current="step"' : ''}>${i < n ? '✓ ' : ''}${T(x)}</span>`).join('')}</div>${aide ? `<span class="small">${aide}</span>` : ''}</div>`;
  }
  function progres() {
    if (CTR.scan) return etapes(1);
    return etapes(0, prochaine());
  }

  /* ---------- L'écran ---------- */
  const CAM = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  // Tourner la photo (26/12/2026, ↻ se confondait avec « Changer ») : une carte et la flèche qui la fait pivoter
  const PIVOT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="10" width="9" height="12" rx="1.5"/><path d="M9 4h5a6 6 0 0 1 6 6v5"/><path d="M16.5 12l3.5 3.5 3.5-3.5"/></svg>';
  const IMG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/></svg>';
  const CARTE = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/></svg>';
  /* 24/12/2026 (Lugia dorée : « les premiers contours qu'il propose sont vraiment sans aucun sens ») : un contour du
     recto dont l'appli n'est pas sûre n'est plus dessiné en vert avec un ✓ pendant la lecture de la carte. Il attend d'être
     vérifié avec l'image de la carte. Renvoie 'sur' (contour et ✓), 'attente' (photo seule) ou 'acaler' (pas confirmé : photo seule et « À cadrer »). */
  function etatContour(f) {
    const c = f === 'recto' && R().contour && R().contour(f); if (!c || c.main || SC.approx || !SC.aCaler[f] || (SC.calOk || {})[f]) return 'sur'; // aCaler : pas encore passée par « Cadrer la carte »
    return SC.refVu ? 'acaler' : 'attente';
  }
  // Vignette : la photo d'origine autour de la carte, avec le contour retenu en vert (11/12/2026) : on voit le calage sans rouvrir
  function vignette(f, img) {
    const c = R().contour && R().contour(f), e = etatContour(f);
    /* Carte à l'envers (26/12/2026) ou couchée (28/12/2026 : « il la remet pas droite… il faudrait qu'il le fasse
       directement dans l'aperçu ») : la vignette montre la carte debout, comme elle sera mesurée. */
    let a = 0; if (c) { const dx = (c.q[1][0] - c.q[0][0]) * c.w, dy = (c.q[1][1] - c.q[0][1]) * c.h; a = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 180 : 0) : dy > 0 ? 270 : 90; }
    const rot = ([x, y]) => a === 90 ? [-y, x] : a === 180 ? [-x, -y] : a === 270 ? [y, -x] : [x, y], boite = L => { const T2 = L.map(rot), xs = T2.map(p => p[0]), ys = T2.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
    const photo = c && `<image href="${c.src}" width="${c.w}" height="${c.h}"/>`, g = h => a ? `<g transform="rotate(${a})">${h}</g>` : h;
    // Pas de contour à montrer : la photo entière (tournée seulement si elle est elle-même en largeur : le contour n'est pas sûr)
    if (c && e !== 'sur') { if ((a % 180 && c.w <= c.h) || (f === 'recto' && SC.files.recto && (SC.droite === SC.files.recto || SC.tourneeMain === SC.files.recto))) a = 0; const [x0, y0, x1, y1] = boite([[0, 0], [c.w, c.h]]);
      return `<svg class="scn-cont" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(T('Avant'))}">${g(photo)}</svg>`; }
    if (!c) return `<img src="${img}" alt="">`;
    const P = c.q.map(([x, y]) => [x * c.w, y * c.h]), [x0, y0, x1, y1] = boite(P), m = Math.max(x1 - x0, y1 - y0) * 0.07;
    const vb = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m].map(v => Math.round(v)).join(' '), sw = Math.max(x1 - x0, y1 - y0) / 80;
    return `<svg class="scn-cont" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(T('Contour de la carte'))}">${g(`${photo}<path d="${R().traceCarte(P)}" data-coins="${P.map(p => p.map(v => Math.round(v)).join(' ')).join(' ')}" fill="none" stroke="var(--gain)" stroke-width="${sw.toFixed(1)}" stroke-linejoin="round"/>`)}</svg>`;
  }
  // 26/12/2026 : le centrage se lance entre « Recadrer » et le picto « Changer la photo », sous le recto ; dès que la photo est
  // là, carte reconnue ou non, donc il ne bouge pas. Carte déjà analysée : « Voir le résultat » prend le relais (actions)
  const centrer = (off, f) => relance() || (CTR.key && analysee()) ? '' : `<button type="button" class="scn-b scn-centrer" data-sc="go" data-v="${f}" aria-label="${esc(T('Mesurer le centrage'))}"${SC.attend ? ' aria-busy="true"' : off}>${T('Centrage')}</button>`;
  function bloc(f) {
    const img = imgOf(f), busy = SC.busy === f, off = SC.busy ? ' disabled' : '';
    const offc = SC.busy && SC.busy !== 'recto' && SC.busy !== 'verso' ? ' disabled' : ''; // une photo se met en place : l'autre face peut déjà être choisie (elle attend son tour)
    const choix = `<span class="scn-acts">${guidee() ? `<button type="button" class="scn-b" data-sc="photo" data-v="${f}"${offc}>${CAM} ${T('Photo')}</button>` : tel() ? `<label class="scn-b">${CAM} ${T('Photo')}<input type="file" accept="image/*" capture="environment" class="sr" data-scface="${f}"${offc}></label>` : ''}<label class="scn-b">${IMG} ${T(tel() ? 'Choisir' : 'Choisir une photo')}<input type="file" accept="image/*" class="sr" data-scface="${f}"${offc}></label></span>`;
    // 29/12/2026 (« je mettrai pas trop de boutons… si on appuie sur une photo, ça emmène sur choisir de reprendre avec l'appareil ou
    // recharger », et « on peut l'enlever ce truc vert coché, vu qu'il y a déjà coché au centre avec la carte reconnue ») : la photo ouvre
    // elle-même ses gestes (menuPhoto) ; plus de pictos posés dessus, plus de coche, et il ne reste que « Centrage » dessous.
    const aCadrer = (SC.aCaler[f] && !(SC.plusTard || {})[f]) || etatContour(f) === 'acaler';
    const slot = busy ? '<span class="lum-spin" aria-hidden="true"></span>' : img ? `<button type="button" class="scn-photo" data-sc="photomenu" data-v="${f}" aria-haspopup="dialog" aria-label="${esc(T(f === 'recto' ? 'Photo de l’avant' : 'Photo de l’arrière') + ' : ' + T('Changer la photo'))}"${off}>${vignette(f, img)}</button>${aCadrer ? `<button type="button" class="scn-acaler" data-sc="recaler" data-v="${f}"${off}>${T('À cadrer')}</button>` : ''}` : `<span class="scn-vide">${CARTE}${choix}</span>`;
    const ctr = img && !busy ? centrer(off, f) : '';
    const fait = img && !busy ? `${f === 'verso' && SC.douteVerso ? `<span class="scn-doute" role="status">${T('Dos non reconnu')}</span>` : ''}${f === 'verso' && SC.dosVu && SC.files.verso === SC.dosVu ? `<button type="button" class="linkbtn scn-dos" data-sc="cestrecto"${off}>${T('C’est l’avant')}</button>` : ''}${ctr ? `<span class="scn-acts row2">${ctr}</span>` : ''}` : '';
    return `<div class="scn-face" data-scdrop="${f}"><div class="scn-h"><b>${T(f === 'recto' ? 'Avant' : 'Arrière')}</b>${f === 'verso' ? `<span>${T('Facultatif')}</span>` : ''}</div><div class="scn-slot${img && !busy ? ' plein' : ''}">${slot}</div>${fait}</div>`;
  }
  const CADRE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/></svg>';
  // Les gestes d'une photo, ouverts en la touchant : la reprendre, en choisir une autre, la recadrer, la tourner
  function menuPhoto(f) {
    if (SC.busy || !imgOf(f)) return;
    const d = document.createElement('dialog'), titre = T(f === 'recto' ? 'Photo de l’avant' : 'Photo de l’arrière'); d.className = 'sheet scn-menu'; d.setAttribute('aria-label', titre);
    const cam = guidee() ? `<button type="button" class="extlink" data-sc="photo" data-v="${f}">${CAM}<b>${T('Reprendre la photo')}</b></button>`
      : tel() ? `<label class="extlink">${CAM}<b>${T('Reprendre la photo')}</b><input type="file" accept="image/*" capture="environment" class="sr" data-scface="${f}"></label>` : '';
    d.innerHTML = `<div class="sheet-in"><b class="scn-menu-t">${titre}</b><div class="stack">${cam}
      <label class="extlink">${IMG}<b>${T('Choisir une autre photo')}</b><input type="file" accept="image/*" class="sr" data-scface="${f}"></label>
      <button type="button" class="extlink" data-sc="recaler" data-v="${f}">${CADRE}<b>${T('Recadrer')}</b></button>
      <button type="button" class="extlink" data-sc="tourne" data-v="${f}">${PIVOT}<b>${T('Tourner')}</b></button></div></div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('button[data-sc]')) d.close(); });
    d.addEventListener('change', () => d.close()); // la photo est choisie : charger() prend la suite
    d.showModal();
  }
  const sansDetail = () => !SC.det.length && SC.busy !== 'det' && !FACES.some(f => imgOf(f) && ctrLue(f));
  // 26/12/2026 (la ligne prenait toute la largeur) : une option, donc un petit bouton à côté de « Ma collection » ; le toucher ouvre le choix des photos, puis la section des détails s'affiche
  const pousse = () => sansDetail() ? `<label class="scn-b soft scn-pousse">${PLUS}${T('Analyse poussée')}<input type="file" accept="image/*" multiple class="sr" data-scdet="1"${SC.busy ? ' disabled' : ''} aria-label="${esc(T('Ajouter des gros plans'))}"></label>` : '';
  function details() {
    // Écran d'arrivée allégé (17/12/2026, test avec 6 profils) : les gros plans ne se proposent qu'une fois la carte analysée, ou s'il y en a déjà
    // Avant l'analyse : « Analyse poussée » est un petit bouton à côté de « Ma collection » (pousse())
    if (sansDetail()) return '';
    const n = SC.det.length, busy = SC.busy === 'det', off = SC.busy ? ' disabled' : '';
    const ths = SC.det.map((x, i) => `<button type="button" class="scn-th" data-sc="voir" data-i="${i}" aria-label="${esc(T('Détail {0}', i + 1))}"${off}><img src="${x.th}" alt=""></button>` /* face et type trouvés tout seuls : plus de pastilles R/V ni d'icône (17/12/2026) */).join('');
    const plus = busy ? '<span class="scn-th scn-plus"><span class="lum-spin" aria-hidden="true"></span></span>'
      : n < MAXD ? `<label class="scn-th scn-plus" aria-label="${esc(T('Ajouter'))}"><span aria-hidden="true">+</span><input type="file" accept="image/*" multiple class="sr" data-scdet="1"${off}></label>` : '';
    const vides = Array.from({ length: Math.max(0, MAXD - n - 1) }, () => '<span class="scn-th scn-libre"></span>').join('');
    return `<div class="scn-det"><div class="between"><div class="scn-h"><b>${T('Analyse poussée')}</b><span class="lum-beta">${T('Bêta')}</span></div><span class="small">${T('{0} sur {1}', n, MAXD)}</span></div>
      <div class="scn-ths">${ths}${plus}${vides}</div>${analyserLes(off)}</div>`;
  }
  /* Des photos de détails pas encore lues : leur bouton est dans leur bloc, sous elles, et leur prix à gauche (1/1/2027). Carte déjà
     analysée (« Ajouter des photos » de l'Avis CallIt!, 14/12/2026) : 10 crédits par photo nouvelle. Première analyse (17/12/2026 : on ne
     trouvait pas comment la lancer) : la carte et ses photos d'un coup, carte reconnue ou non, « Offerte » quand elle ne sera pas comptée. */
  function prixLes() {
    const o = parFace(), C = window.CallItCredits, n = new Set(FACES.flatMap(f => nouveaux(o, f))).size;
    return !C ? '' : relance() ? C.prix(C.details(n).photos) : C.prix(n, juryCoche());
  }
  function analyserLes(off) {
    const p = premiere(); if (!p && !relance()) return '';
    const px = prixLes(), prix = SC.busy === 'prep' ? `<span class="small" role="status">${T('Préparation…')}</span>` : px && `<b>${px}</b>`;
    return `<div class="scn-det-go">${prix}<button type="button" class="btn primary" data-sc="relance"${off || (p && enLecture() ? ' disabled' : '')}>${T(p ? 'Lancer l’analyse' : 'Analyser')}</button></div>`;
  }
  // Des photos de détails pas encore lues : sur une carte déjà analysée, ou avant sa première analyse
  function relance() { return iaOk() && SC.det.length && analysee() && aRelancer().length; }
  function premiere() { return iaOk() && SC.det.length && !!imgOf('recto') && !analysee(); }
  // Sous la carte reconnue : l'ajouter tout de suite, ou mesurer son centrage
  // 22/12/2026 : « + » devant l'ajout, « Mesurer le centrage » devenu une règle + « Centrage » sur fond vert pâle (le simple contour semblait
  // inactif), et les deux boutons sur une seule ligne, d'où « Ma collection » (le nom complet reste lu par les lecteurs d'écran)
  const PLUS = '<svg class="scn-plus-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5L12 19M5 12L19 12"/></svg>';
  // 23/12/2026 (la carte qui s'envolait vers Collection faisait « cheap ») : la carte reste en place. Au toucher, le « + »
  // se transforme en coche avec « Ajoutée », puis le bouton devient « Carte suivante » ; le Scanner ne se vide qu'à ce moment-là.
  const DOUX = 'cubic-bezier(.3,.7,.2,1)', DT = 320;
  // Le texte du bouton glisse vers le haut, le nouveau arrive d'en bas
  function texteGlisse(txt, avant, dx) {
    const lib = document.createElement('span'), n = document.createElement('span'), v = document.createElement('span');
    lib.className = 'scn-aj-t'; n.textContent = txt; v.textContent = avant; v.className = 'scn-aj-v'; v.setAttribute('aria-hidden', 'true'); lib.append(n, v);
    n.animate([{ transform: 'translateY(130%)' }, { transform: 'none' }], { duration: DT, easing: DOUX });
    v.animate([{ transform: `translateX(${dx}px)` }, { transform: `translate(${dx}px,-130%)` }], { duration: DT, easing: DOUX, fill: 'forwards' });
    return lib;
  }
  function cocheBouton(b) {
    const svg = b && b.querySelector('.scn-plus-ic'), tr = svg && svg.querySelector('path'); if (!tr) return Promise.resolve();
    const x0 = svg.getBoundingClientRect().left, avant = b.textContent;
    b.style.width = b.offsetWidth + 'px'; b.style.pointerEvents = 'none'; b.removeAttribute('aria-label');
    const lib = texteGlisse(T('Ajoutée'), avant, 0); b.replaceChildren(svg, lib);
    const dx = x0 - svg.getBoundingClientRect().left; lib.replaceWith(texteGlisse(T('Ajoutée'), avant, dx));
    svg.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: DT, easing: DOUX });
    const A = [12, 5, 12, 19, 5, 12, 19, 12], B = [19.5, 6.5, 9.5, 17.5, 4.5, 12.5, 9.5, 17.5]; // les deux traits du « + » deviennent ceux de la coche
    return new Promise(fin => {
      const t0 = performance.now(), pas = t => {
        const k = Math.max(0, Math.min(1, (t - t0) / DT)), q = 1 - Math.pow(1 - k, 3), p = A.map((a, i) => (a + (B[i] - a) * q).toFixed(2));
        tr.setAttribute('d', `M${p[0]} ${p[1]}L${p[2]} ${p[3]}M${p[4]} ${p[5]}L${p[6]} ${p[7]}`);
        if (k < 1) requestAnimationFrame(pas); else setTimeout(fin, 900);
      }; requestAnimationFrame(pas);
    });
  }
  // « ✓ Ajoutée » devient « Carte suivante », et la ligne « Dans ta collection » s'ouvre au-dessus
  function suiteBouton(w0) {
    const b = document.querySelector('.scn-ajout [data-sc="suivante"]'), l = document.querySelector('.scn-ajout .scn-dedans'); if (!b) return;
    const w = b.offsetWidth, txt = b.textContent; b.replaceChildren(texteGlisse(txt, '✓ ' + T('Ajoutée'), 0));
    b.animate([{ width: w0 + 'px' }, { width: w + 'px' }], { duration: DT, easing: DOUX });
    if (l) l.animate([{ height: 0, marginBottom: '-8px', clipPath: 'inset(0 0 100% 0)' }, { height: l.offsetHeight + 'px', marginBottom: 0, clipPath: 'inset(0)' }], { duration: DT, easing: DOUX });
    setTimeout(() => { if (b.isConnected) b.textContent = txt; }, DT);
  }
  // Sous la carte ajoutée : la ranger dans un classeur, puis où elle est (toucher pour en changer) (23/12/2026)
  function ligneRange() {
    const K = window.CallItClasseurs, ou = K && K.ouEst && CTR.itemId && K.ouEst(CTR.itemId);
    const lien = K && K.feuilleRanger ? `<button type="button" class="linkbtn scn-ranger" data-sc="ranger">${ou ? esc(F('« {0} », page {1}', ou.nom, ou.page)) : T('Ranger dans un classeur')}</button>` : '';
    return `<span class="small scn-dedans scn-range"><span class="mc-ok">✓ ${T('Dans ta collection')}</span>${lien}</span>`;
  }
  function actions(c) {
    const off = SC.busy ? ' disabled' : '', dedans = typeof collection !== 'undefined' && collection.some(it => it.key === c.key);
    // Carte déjà analysée (17/12/2026) : « Voir le résultat » au lieu de « Mesurer le centrage », et l'ajout à la collection
    // n'est plus le gros bouton vert (touché par erreur en voulant lancer l'analyse poussée)
    // Photos de détails à lire : le bouton principal est avec elles (analyserLes), rien d'autre n'est en vert ici
    const lancer = premiere() || relance();
    // 26/12/2026 (« du coup le bouton de centrage s'est décalé ») : le centrage reste à sa place (centrer()), carte trouvée ou non
    const fait = analysee() || lancer, pp = pousse(), mes = !relance() && analysee() ? `<button type="button" class="btn scn-second" data-sc="relance"${off}>${T('Voir le résultat')}</button>` : '';
    // Ajoutée d'ici : « Carte suivante » vide le Scanner
    if (dedans && SC.ajoutee === c.key) return `<div class="scn-ajout">${ligneRange()}<button type="button" class="btn ${lancer ? 'scn-second' : 'primary'}" data-sc="suivante"${off}>${T('Carte suivante')}</button>${mes}${pp}</div>`;
    if (fait && !dedans) return `<div class="scn-ajout">${mes}<button type="button" class="linkbtn scn-ajout-lien" data-sc="ajout" aria-label="${esc(T('Ajouter à ma collection'))}"${off}>${PLUS}${T('Ma collection')}</button>${pp}</div>`;
    return `<div class="scn-ajout">${dedans ? `<span class="small mc-ok scn-dedans">✓ ${T('Dans ta collection')}</span><button type="button" class="btn scn-second" data-sc="ajout"${off}>${PLUS}${T('En ajouter une')}</button>` : `<button type="button" class="${fait ? 'linkbtn scn-ajout-lien' : 'btn primary'}" data-sc="ajout" aria-label="${esc(T('Ajouter à ma collection'))}"${off}>${PLUS}${T('Ma collection')}</button>`}${mes}${pp}</div>`;
  }
  // Ajouter : la carte reste à l'écran, le bouton confirme puis propose la carte suivante
  // Nom à part (17/12/2026) : elle s'appelait aussi « ajouter », comme l'ajout des détails plus haut ; la seconde remplaçait la
  // première, et ajouter des gros plans mettait la carte dans la collection puis vidait l'écran (« ça a tout redémarré »).
  async function ajouterCol(bt) {
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key); if (!c || typeof collection === 'undefined' || SC.ajoute) return;
    collection.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: c.key, lang: CTR.lang || (typeof prefLang === 'function' ? prefLang(c) : 'en'), cond: 'NM', rev: ctrRev(c), grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: new Date().toISOString().slice(0, 10), note: '' });
    saveCol(); if (typeof recordHistory === 'function') recordHistory();
    // La photo lue est bien celle de cette carte (et pas un scan d'avant, la carte venant de sa fiche)
    if (window.CallItPartageScans && stLu() && SC.files.recto && SC.luFichier === SC.files.recto) CallItPartageScans.valider('scan', c.key, 'gardee', stLu().via);
    if (window.CallItEtape) CallItEtape('parcours/scanner-ajout-direct');
    // Le centrage mesuré ensuite et l'analyse déjà faite vont avec cet exemplaire
    CTR.itemId = collection[collection.length - 1].id; SC.ajoutee = c.key; if (analysee() && typeof ctrGarde === 'function') ctrGarde();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { render(); toast(T('Ajoutée à ta collection')); return; }
    const w = bt ? bt.offsetWidth : 0; SC.ajoute = true; try { await cocheBouton(bt); } finally { SC.ajoute = false; }
    if (route() !== 'scanner' || SC.ajoutee !== CTR.key || !bt || !bt.isConnected) return;
    render(); suiteBouton(w);
  }
  // Sous les photos, une fois le recto là : l'Analyse poussée (l'écran garde le recto, le verso et le bouton, 17/12/2026)
  function bouton() {
    const r = imgOf('recto'), ok = iaOk();
    if (relance() || premiere()) return ''; // les photos nouvelles ont leur bouton avec elles (analyserLes)
    if (SC.busy === 'prep') return `<div class="scn-go"><span class="small" role="status">${T('Préparation…')}</span></div>`;
    if (!r) return ''; // l'aide sous les étapes dit déjà d'ajouter le recto
    // 26/12/2026 : dès que le recto est là, la mesure peut commencer ; la carte se lit ou se choisit pendant ce temps
    const deja = ok && !aRelancer().length;
    if (CTR.key && analysee()) return ''; // « Voir le résultat » est sous la carte reconnue (actions)
    const reste = (CTR.key || enLecture() || SC.busy === 'recto' || SC.lireApres ? '' : pousse()) + (deja ? `<span class="small">${T('Déjà analysée : le résultat suit.')}</span>` : '');
    return reste ? `<div class="scn-go">${reste}</div>` : '';
  }
  function view() {
    // Téléphone : le bouton est juste sous les photos, au-dessus de la carte trouvée ou des cartes possibles, donc il ne bouge pas
    const ord = !window.matchMedia || matchMedia('(min-width: 900px)').matches;
    const c = CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
    return `<div class="top top-start">${backBtn()}<h1 class="title">${T('Analyser une carte')}</h1></div>
    <div class="pad stack scn" style="gap:12px">
      ${progres()}
      ${c && !imgOf('recto') ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${numScan(c)}</div>` : ''}
      <div hidden>${FACES.map(f => `<button type="button" data-act="ctrside" data-v="${f}" tabindex="-1"></button>`).join('')}</div>
      ${window.CallItAidePhoto && !SC.busy && !imgOf('recto') && !imgOf('verso') ? CallItAidePhoto.ligne() : ''}
      <div class="scn-faces">${bloc('recto')}${carte()}${milieu()}${bloc('verso')}${SC.files.recto && SC.files.verso && imgOf('recto') && imgOf('verso') ? `<button type="button" class="scn-swap" data-sc="echanger" aria-label="${esc(T('Échanger avant et arrière'))}" title="${esc(T('Échanger avant et arrière'))}"${SC.busy ? ' disabled' : ''}>⇄</button>` : ''}${ord ? '' : bouton()}</div>
      ${details()}
      ${ord ? bouton() : ''}
      ${CTR.key && !SC.autre && stLu() && window.CallItPartageScans ? CallItPartageScans.question() : ''}<div class="scn-bas">${(imgOf('recto') || imgOf('verso')) && !(CTR.key && SC.ajoutee === CTR.key) /* « Carte suivante » le fait déjà */ ? `<button type="button" class="scn-b soft" data-sc="suivante"${SC.busy ? ' disabled' : ''}>${T('Analyser une nouvelle carte')}</button>` : ''}<a class="scn-b soft" href="#/analyses">${T('Mes analyses')}</a></div>
    </div>${tabs('')}`;
  }

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    const n = e.target.closest && e.target.closest('[data-scneuf]'); if (n) { neuf(''); if (route() === 'scanner') render(); return; } // « Une carte » de la fenêtre du scan
    const t = e.target.closest && e.target.closest('[data-sc]'); if (!t || route() !== 'scanner') return;
    const a = t.dataset.sc;
    if (a === 'photo') photo(t.dataset.v);
    else if (a === 'photomenu') menuPhoto(t.dataset.v);
    else if (a === 'recaler') recaler(t.dataset.v);
    else if (a === 'tourne') tourner(t.dataset.v);
    else if (a === 'cestrecto') cestRecto();
    else if (a === 'echanger') echanger();
    else if (a === 'voir') voir(+t.dataset.i);
    else if (a === 'go') mesurer(t.dataset.v);
    else if (a === 'ajout') ajouterCol(t);
    else if (a === 'ranger') { if (CTR.itemId) CallItClasseurs.feuilleRanger(CTR.itemId, render); }
    else if (a === 'suivante') { neuf(''); render(); window.scrollTo(0, 0); }
    else if (a === 'relance') scanner();
    else if (a === 'pick') { const av = CTR.type; CTR.key = t.dataset.key; CTR.ref = null; SC.cle = true; SC.autre = false; SC.sans = false; if (typeof ctrAdapteType === 'function') ctrAdapteType(av); if (retourCentrage()) return; render(); calerParRef(); coteAttend(langueChoisie()); }
    else if (a === 'zoom') agrandir(t.dataset.key);
    else if (a === 'toutes') { SC.toutes = true; render(); }
    else if (a === 'autre') { SC.autre = !SC.autre; render(); }
    else if (a === 'sans') { SC.sans = true; render(); }
    else if (a === 'choisir') { SC.sans = false; render(); }
  });
  // Langue changée juste après l'ajout : l'exemplaire ajouté la suit
  document.addEventListener('click', e => {
    if (route() !== 'scanner' || !SC.ajoutee || SC.ajoutee !== CTR.key || !(e.target.closest && e.target.closest('[data-act="ctrex"][data-k="lang"]'))) return;
    setTimeout(langueRangee, 0);
  }, true);
  // Une carte trouvée par la recherche (#agres, app/centrage.js pose CTR.key) : elle vient de cet écran
  document.addEventListener('click', e => { if (route() === 'scanner' && e.target.closest && e.target.closest('[data-act="agcard"]')) { SC.cle = true; SC.autre = false; SC.sans = false; setTimeout(retourCentrage, 0); } }, true);
  // Nouvelle photo prise ou choisie depuis le calage ouvert d'ici : c'est elle qui sera lue et gardée pour cette face
  document.addEventListener('change', e => {
    const i = e.target; if (!SC.recal || !i || !(i.id === 'ctrfile' || i.id === 'ctrfile2') || !i.files || !i.files[0]) return;
    SC.files[SC.recal] = i.files[0]; if (SC.recal === 'recto') SC.lireApres = i.files[0];
  }, true);
  function choisie(i) {
    if (!i || !i.files || !i.files.length) return;
    if (i.matches('[data-scautre]')) { const f = i.files[0]; i.value = ''; SC.ouvert = null; autrePhoto(f); return; }
    if (route() !== 'scanner') return;
    if (i.dataset.scface) { const f = i.files[0]; i.value = ''; charger(i.dataset.scface, f); }
    else if (i.dataset.scdet) { const fs = [...i.files]; i.value = ''; ajouter(fs); }
  }
  // 20/12/2026 : la fenêtre « choisir une photo » reste ouverte plusieurs secondes ; si l'écran se redessine pendant ce temps
  // (la carte du recto vient d'être lue), le bouton touché n'est plus dans la page et son choix était perdu sans un mot
  // (« j'essaie d'ajouter le verso pendant que le scan cherche le recto, ça ne fonctionne pas »). On l'écoute lui-même.
  document.addEventListener('click', e => {
    const i = e.target && e.target.matches && e.target.matches('input[type=file][data-scface], input[type=file][data-scdet], input[type=file][data-scautre]') ? e.target : null;
    if (!i) return; document.querySelectorAll('body > input[data-scgarde]').forEach(x => { if (x !== i) x.remove(); }); SC.ouvert = { i, t: Date.now() };
    if (i.scEcoute) return; i.scEcoute = true;
    i.addEventListener('change', () => { if (!i.isConnected) choisie(i); });
  }, true);
  /* « Autre photo » sous une analyse : elle se prend au Scanner, comme toutes les autres. La carte est connue : le cadre et les traits
     suivent, puis l'analyse repart. Pas encore connue, ou photo refusée : on reste au Scanner, avec ses boutons. */
  async function autrePhoto(file) {
    const f = CTR.side, arrive = new Promise(ok => { addEventListener('hashchange', ok, { once: true }); setTimeout(ok, 400); });
    location.hash = '#/scanner' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''); await arrive;
    await charger(f, file);
    if (f === 'verso' && SC.aCaler.verso && route() === 'scanner') await mesurer('verso');
    if (route() !== 'scanner') SC.suite = 'analyse';
  }
  // Et le bouton touché reprend sa place dans l'écran redessiné, tant que sa fenêtre peut être ouverte (3 min)
  function remet() {
    const o = SC.ouvert; if (!o) return;
    if (Date.now() - o.t > 18e4) { SC.ouvert = null; return; }
    if (o.i.isConnected || route() !== 'scanner' || o.i.matches('[data-scautre]')) return;
    const k = o.i.dataset.scface ? 'scface' : 'scdet', cap = o.i.hasAttribute('capture');
    const n = [...document.querySelectorAll(`input[type=file][data-${k}]`)].find(x => x.dataset[k] === o.i.dataset[k] && x.hasAttribute('capture') === cap);
    o.i.disabled = false;
    // Pas de bouton équivalent dans l'écran du moment : il attend, caché, hors de l'écran (son choix arrive quand même)
    if (n) n.replaceWith(o.i); else { o.i.classList.add('sr'); o.i.dataset.scgarde = '1'; document.body.appendChild(o.i); }
  }
  try { new MutationObserver(remet).observe(document.getElementById('app') || document.body, { childList: true, subtree: true }); } catch (er) { /* vieux navigateur : remet() après chaque rendu suffit */ }
  document.addEventListener('change', e => {
    const i = e.target;
    // « Mesure aussi le verso » au bout des bordures du recto : la photo du verso se prend là, sans revenir au Scanner
    if (i && i.dataset && i.dataset.scverso && i.files && i.files[0] && route() === 'centrage') {
      // « Ton centrage » reste à l'écran pendant que la photo se met en place (20/12/2026 : sinon un écran vide « Prendre une
      // photo » puis les traits passaient une demi-seconde avant le calage) ; le bouton montre que ça travaille
      const f = i.files[0], l = i.closest('label'); i.value = '';
      if (l && !l.querySelector('.lum-spin')) { l.setAttribute('aria-busy', 'true'); l.insertAdjacentHTML('afterbegin', '<span class="lum-spin scn-pose" aria-hidden="true"></span> '); }
      SC.gel = Date.now(); charger('verso', f).finally(() => { if (SC.gel) { SC.gel = 0; render(); } }); return;
    }
    choisie(i);
  });

  // Ordinateur : une photo glissée sur l'écran (30/11/2026 : impossible de mettre le recto, l'ancienne fenêtre
  // acceptait les photos glissées). Sur Recto ou Verso : cette face ; ailleurs : le recto s'il manque, sinon le verso, sinon les détails.
  const images = e => [...((e.dataTransfer && e.dataTransfer.files) || [])].filter(f => /^image\//.test(f.type));
  document.addEventListener('dragover', e => {
    if (route() !== 'scanner' || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    document.querySelectorAll('.scn-face.scn-over').forEach(x => x.classList.remove('scn-over'));
    const z = e.target.closest && e.target.closest('[data-scdrop]'); if (z) z.classList.add('scn-over');
  });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.querySelectorAll('.scn-face.scn-over').forEach(x => x.classList.remove('scn-over')); });
  document.addEventListener('drop', e => {
    if (route() !== 'scanner') return;
    e.preventDefault(); document.querySelectorAll('.scn-face.scn-over').forEach(x => x.classList.remove('scn-over'));
    const fs = images(e); if (!fs.length || SC.busy) return;
    const z = e.target.closest && e.target.closest('[data-scdrop]');
    const f = z ? z.dataset.scdrop : !imgOf('recto') ? 'recto' : !imgOf('verso') ? 'verso' : '';
    if (f) { const o = SC.files[f === 'recto' ? 'verso' : 'recto']; charger(f, fs.find(x => !meme(x, o)) || fs[0]); } else ajouter(fs);
  });

  /* ---------- Recto et verso qui s'écartent, et la carte reconnue entre les deux (21/12/2026) ----------
     Maquette v4 validée (apercus/scanner-ecart) : avant le recto, les deux cases sont collées au milieu. La photo du
     recto posée, elles s'écartent ; une copie de la carte vient au centre et une loupe passe sur le nom, l'illustration puis le numéro
     pendant la lecture. Carte trouvée : les cartes proches défilent et s'arrêtent sur la bonne, la carte se retourne sur son image,
     un point vert grandit et le ✓ se dessine ; sur ordinateur elle se range à côté de son nom. Puis chaque ligne arrive comme une
     petite bulle, l'une après l'autre. Pas de fondu, pas de flash. Tout se joue dans un calque posé sur la page (pointer-events
     none) : les éléments de l'écran sont repris à chaque image, l'écran peut se redessiner pendant l'animation. */
  const ECART = (() => {
    const E = { io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out: x => 1 - Math.pow(1 - x, 3) };
    const ressort = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(9 * x) * (1 - x);
    const cl = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))), L = (a, b, k) => a + (b - a) * k;
    const ord = () => matchMedia('(min-width: 900px)').matches;
    const calme = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let A = null, G = null; // l'animation en cours ; le dernier glissement (glisse)
    const fins = [], finie = () => A ? new Promise(r => fins.push(r)) : G || Promise.resolve(); // tenue quand plus rien ne bouge
    const q = s => app.querySelector(s), rect = el => el.getBoundingClientRect();
    const mode = () => { const f = q('.scn-faces'); return !f ? '' : f.querySelector(':scope > .scn-carte') ? 'trio' : 'paire'; };
    function avant() {
      if (route() !== 'scanner') return null;
      const r = q('.scn-faces [data-scdrop="recto"]'), v = q('.scn-faces [data-scdrop="verso"]');
      return { mode: mode(), r: r && rect(r), v: v && rect(v), ap: !!q('.scn-verif'), cle: carteVue(), centre: !!(r && acts(r)), fichier: SC.files.recto, cote: [CTR.key, prix()], vig: vig(), hauts: suivants().map(e => [e.classList[0], rect(e).top]) };
    }
    const carteVue = () => CTR.key || (apercu() || {}).key || '';
    // L'édition vérifiée, la carte déjà à l'écran : le ✓ prend la place du rond ; une autre édition arrive en se retournant
    function verifiee(av) {
      if (A || !av.ap || av.fichier !== SC.files.recto || q('.scn-verif') || !CTR.key) return;
      app.querySelectorAll('.scn-coche').forEach(e => e.animate([{ transform: 'scale(.3)' }, { transform: 'scale(1.15)', offset: .6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }));
      if (av.cle !== CTR.key) app.querySelectorAll('.scn-mid-art, .scn-carte .mc-art').forEach(e => e.animate([{ transform: 'perspective(600px) rotateY(-90deg)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }));
    }
    const vig = () => q('.scn-faces [data-scdrop="recto"] .scn-photo > *'), cadre = e => e.tagName + e.getAttribute('viewBox') + !!e.querySelector('path');
    // La même photo, son contour trouvé après l'animation (calerParRef) : la vignette d'avant s'efface par-dessus la nouvelle. L'écran se
    // redessine deux fois de suite à ce moment-là : le fondu reprend où il en était. F : l'ancienne vignette et le début du fondu
    let F = null;
    function contourDoux(av) {
      const n = vig(), t = performance.now(); if (A || !n || av.fichier !== SC.files.recto) { F = null; return; }
      if (av.vig && cadre(av.vig) !== cadre(n)) F = { a: av.vig, t0: t };
      if (!F || t - F.t0 >= DT) { F = null; return; }
      const a = F.a; a.setAttribute('aria-hidden', 'true'); a.style.cssText = 'position:absolute;inset:0'; n.after(a);
      const x = a.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DT, fill: 'forwards' }); x.currentTime = t - F.t0; x.finished.catch(() => {}).then(() => { if (x.playState === 'finished') a.remove(); });
    }
    const prix = () => (q('.scn-cote:not(.att) b') || {}).textContent || '';
    const neuve = () => { if (!calme()) app.querySelectorAll('.scn-cote b').forEach(b => b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })); }; // une autre cote (langue lue ou choisie) : elle seule change, en fondu
    const acts = c => c.querySelector(':scope > .scn-acts'); // « Centrage », sous la photo
    /* Ce qui suit les photos (gros plans, boutons du bas) reste collé dessous ; dès que quelque chose arrive au-dessus, ça descend en
       douceur et ce qui arrive se déplie derrière (demande du 31/12/2026 : « que ce soit coller et que ça se déplace en transition si il
       y a quelque chose après »). Ici, hors de l'animation : lecture longue, « Ce n'est pas elle ? », gros plans ajoutés. */
    const suivants = () => { const f = q('.scn-faces'), l = f ? [...f.parentNode.children] : []; return l.slice(l.indexOf(f) + 1); };
    function glisse(av) {
      if (A || !SC.files.recto || av.fichier !== SC.files.recto || route() !== 'scanner') return;
      const h = new Map(av.hauts), l = suivants().filter(e => h.has(e.classList[0])).map(e => [e, h.get(e.classList[0]) - rect(e).top]), o = { duration: DT, easing: DOUX };
      l.forEach(([e, d], i) => {
        const pris = i ? l[i - 1][1] : 0; if (Math.abs(d) > 1) { const g = G = e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], o).finished.catch(() => {}).then(() => { if (G === g) G = null; }); }
        if (d < pris - 1) e.previousElementSibling.animate([{ clipPath: `inset(-8px -8px ${pris - d}px)` }, { clipPath: 'inset(-8px -8px 0px)' }], o);
      });
    }
    function apres(av) {
      if (!av || calme()) return;
      if (av.cote[1] && av.cote[0] === CTR.key && prix() && prix() !== av.cote[1]) neuve();
      contourDoux(av);
      if (A) { pose(performance.now()); return; } // déjà en cours : les nouveaux éléments sont posés tout de suite, sans passer par leur place finale
      if (av.mode !== 'paire' || mode() !== 'trio' || !av.r || !SC.files.recto) { verifiee(av); Promise.resolve().then(() => glisse(av)); return; }
      const f = q('.scn-faces'), r = q('.scn-faces [data-scdrop="recto"]'), m = q('.scn-faces > .scn-carte'), v = q('.scn-faces [data-scdrop="verso"]');
      if (!f || !r || !m || !v) return;
      // géométrie finale (mise en page normale), puis départ : les deux cases comme avant, le milieu fermé
      const rr = rect(r), mr = ord() ? rect(m) : rect(q('.scn-faces > .scn-mid') || m), vr = rect(v);
      A = { t0: performance.now(), fichier: SC.files.recto, w0: av.r.width, g0: Math.max(0, av.v.left - av.r.right), w1: rr.width, m1: mr.width, g1: (vr.left - rr.right - mr.width) / 2, h0: av.r.height,
        centre: av.centre, lecture: enLecture(), tR: null, cartes: null, calque: null, fin: false };
      calque(); image(performance.now());
    }
    function calque() {
      const c = document.createElement('div'); c.className = 'scn-calque'; c.setAttribute('aria-hidden', 'true');
      c.innerHTML = `<div class="scn-cp"><div class="scn-cp-in"><div class="scn-cp-f"><img alt=""></div><div class="scn-cp-b"><img alt=""></div></div></div>
        <div class="scn-loupe"><img alt=""><i></i></div><div class="scn-tapis"><div class="scn-tapis-in"></div><svg class="scn-tapis-cadre"><rect pathLength="100" stroke-dasharray="100"/></svg></div>
        <svg class="scn-cp-coche" viewBox="0 0 24 24"><circle cx="12" cy="12" r="0"/><path d="M7 12.4l3.3 3.3L17.2 8.6" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>`;
      document.body.appendChild(c); A.calque = c;
    }
    function stop() {
      if (!A) return; const c = A.calque; A = null; if (c) c.remove(); fins.splice(0).forEach(f => f());
      const f = q('.scn-faces'); if (f) { f.removeAttribute('style'); f.querySelectorAll('[style*="--scn"], .scn-anim-cache, [data-scn-b]').forEach(e => { e.classList.remove('scn-anim-cache'); e.removeAttribute('data-scn-b'); e.style.transform = ''; e.style.visibility = ''; e.style.transformOrigin = ''; e.style.transition = ''; e.style.marginBottom = ''; e.style.contain = ''; e.style.overflow = ''; }); }
      app.querySelectorAll('.scn-face, .scn-face > .scn-acts, .scn-go, .scn-go > *, .scn-det, .scn-bas, .scn-carte, .scn-mid, .scn-mid-non, .scn-mid-art, .scn-mid-nom > *, .scn-leg > *, .scn-coche, .mc-art, .mc-row > .stack > *, .scn-ex > .stack > *, .scn-ajout > *, .scn-lect > *, .mc-tiles, .scn-carte > *').forEach(e => { e.style.transform = ''; e.style.translate = ''; e.style.visibility = ''; e.style.transformOrigin = ''; e.style.transition = ''; e.style.marginBottom = ''; e.style.height = ''; e.style.paddingTop = ''; e.style.paddingBottom = ''; e.style.overflow = ''; e.style.minHeight = ''; e.style.contain = ''; e.style.clipPath = ''; });
    }
    const montre = (el, k, origine) => { if (!el) return; const s = ressort(k), b = el.offsetHeight > 90 ? 0.88 : 0.3; el.style.transition = 'none'; el.style.transformOrigin = origine || '0% 50%'; el.style.visibility = k > 0 ? '' : 'hidden'; el.style.transform = k >= 1 ? '' : `translateY(${((1 - Math.min(1, s)) * 10).toFixed(1)}px) scale(${(b + (1 - b) * s).toFixed(3)})`; };
    function image(now) { if (pose(now)) requestAnimationFrame(image); }
    function pose(now) { // faux : l'animation est finie
      if (!A) return false;
      if (route() !== 'scanner' || SC.files.recto !== A.fichier) { stop(); return false; }
      const t = (now - A.t0) / 1000, o = ord();
      const f = q('.scn-faces'), r = q('.scn-faces [data-scdrop="recto"]'), v = q('.scn-faces [data-scdrop="verso"]'), m = q('.scn-faces > .scn-carte'), mid = q('.scn-faces > .scn-mid'), go = q('.scn-go');
      if (!f || !r || !v || !m) { stop(); return false; }
      const ap = apercu(), lit = enLecture() && !ap, c = ap || CTR.key && typeof BYKEY !== 'undefined' && BYKEY.get(CTR.key);
      if (lit || ap) A.lecture = true;
      if (A.trouve && !c) { stop(); return false; } // la carte de l'image n'a pas été confirmée : les propositions prennent la place
      const luFini = !lit && SC.luFichier === A.fichier && typeof scanFile !== 'undefined' && scanFile === A.fichier && !!stLu(); // luFichier : posé en même temps que la carte reconnue (lireCarte0)
      if (A.tR == null && (c || luFini) && !lit && t > 0.2) { A.tR = t; const st = stLu(); A.vite = !!ap; A.cartes = c && !ap && st && st.results ? st.results.filter(x => x && x.key).slice(0, 6) : []; A.trouve = !!c; }
      // 1. l'écart (0 → 0,9 s) : colonnes recalculées à chaque image, le milieu ne pèse rien tant qu'il s'ouvre
      const kS = E.io(cl(t, 0, 0.9));
      if (kS < 1) {
        f.style.justifyContent = 'center';
        f.style.gridTemplateColumns = `${L(A.w0, A.w1, kS).toFixed(1)}px ${L(0, A.m1, kS).toFixed(1)}px ${L(A.w0, A.w1, kS).toFixed(1)}px`;
        f.style.columnGap = L(A.g0 / 2, A.g1, kS).toFixed(1) + 'px';
        (o ? m : mid || m).style.contain = 'size'; (o ? m : mid || m).style.overflow = 'hidden';
      } else { f.style.justifyContent = ''; f.style.gridTemplateColumns = ''; f.style.columnGap = ''; m.style.contain = ''; if (mid) mid.style.contain = ''; }
      const ca = A.centre ? null : acts(r); // « Centrage » sort de sous la photo pendant que la case rétrécit : son bas ne saute pas
      if (ca) { r.style.overflow = kS < 1 ? 'hidden' : ''; ca.style.marginBottom = kS < 1 ? (-(ca.offsetHeight + 10) * (1 - kS)).toFixed(1) + 'px' : ''; }
      // 2. la copie de la carte quitte la case du recto pour le centre (0,4 → 1,3 s)
      const slot = r.querySelector('.scn-slot'), sr = rect(slot), sw = sr.width * 0.84, sh = sw * 88 / 63;
      const dep = { x: sr.left + (sr.width - sw) / 2, y: sr.top + (sr.height - sh) / 2, w: sw, h: sh };
      let cen;
      if (o) { const pr = rect(m), cw = 150; cen = { x: pr.left + (pr.width - cw) / 2, y: pr.top + 34, w: cw, h: cw * 88 / 63 }; }
      else { const art = mid && mid.querySelector('.scn-mid-art'); const ar = art ? rect(art) : rect(m); cen = { x: ar.left, y: ar.top, w: ar.width, h: ar.width * 88 / 63 }; }
      const kF = E.io(cl(t, 0.4, 1.3));
      let R = { x: L(dep.x, cen.x, kF), y: L(dep.y, cen.y, kF) - Math.sin(kF * Math.PI) * 30, w: L(dep.w, cen.w, kF), h: L(dep.h, cen.h, kF) };
      // 3. la loupe : nom, illustration, numéro, en boucle tant que la carte se lit (au moins un tour)
      const T1 = 1.2, CYC = [[.3, .09, .5], [.5, .34, .4], [.8, .925, .4]], MV = .25, tour = CYC.reduce((a, p) => a + p[2] + MV, 0);
      const lecture = A.lecture;
      let tSortie = 1.3; // sans lecture (carte déjà connue) : pas de loupe
      if (lecture) tSortie = A.tR == null ? 1e6 : Math.max(A.tR, T1 + 0.5); // réponse connue : la loupe s'en va, sans finir son tour (31/12/2026)
      const C = A.calque, cp = C.querySelector('.scn-cp'), cpIn = C.querySelector('.scn-cp-in'), lp = C.querySelector('.scn-loupe'), tap = C.querySelector('.scn-tapis'), coche = C.querySelector('.scn-cp-coche');
      const srcR = imgOf('recto'); const fImg = cp.querySelector('.scn-cp-f img'); if (srcR && fImg.getAttribute('src') !== srcR) { fImg.src = srcR; lp.querySelector('img').src = srcR; }
      if (lecture && t >= T1 && t < tSortie + 0.25) {
        const tl = (t - T1) % tour, px = k => [cen.x + k[0] * cen.w, cen.y + k[1] * cen.h];
        let pos = null, acc = 0;
        for (let i = 0; i < CYC.length && !pos; i++) { const p = CYC[i], n = CYC[(i + 1) % CYC.length]; if (tl < acc + p[2]) pos = px(p); else if (tl < acc + p[2] + MV) { const k = E.io((tl - acc - p[2]) / MV), a = px(p), b = px(n); pos = [L(a[0], b[0], k), L(a[1], b[1], k) - Math.sin(k * Math.PI) * 10]; } acc += p[2] + MV; }
        if (t >= tSortie) pos = A.pos ? [cen.x + A.pos[0] * cen.w, cen.y + A.pos[1] * cen.h] : px(CYC[2]); else A.pos = [(pos[0] - cen.x) / cen.w, (pos[1] - cen.y) / cen.h];
        const lz = o ? 74 : 46, z = 2.4, sc = E.out(cl(t, T1, T1 + .25)) * (1 - E.io(cl(t, tSortie, tSortie + .25)));
        Object.assign(lp.style, { display: sc > 0 ? 'block' : 'none', left: (pos[0] - lz / 2) + 'px', top: (pos[1] - lz / 2) + 'px', width: lz + 'px', height: lz + 'px', transform: `scale(${sc.toFixed(3)})` });
        Object.assign(lp.querySelector('img').style, { width: cen.w * z + 'px', height: cen.h * z + 'px', transform: `translate(${(-(pos[0] - cen.x) * z + lz / 2 - 2.5).toFixed(1)}px, ${(-(pos[1] - cen.y) * z + lz / 2 - 2.5).toFixed(1)}px)` });
      } else lp.style.display = 'none';
      // 4. la suite : carte trouvée (tapis des cartes proches, retournement, coche) ou pas sûre (la copie s'efface en bulle)
      const t4 = lecture ? tSortie + 0.25 : 1.3;
      const trouve = A.tR != null ? A.trouve : !lit && !!c;
      const nTap = trouve && A.cartes && A.cartes.length > 1 ? A.cartes.length : 0, dTap = nTap ? 0.95 : 0;
      const mw = o ? 46 : 30, bh = mw * 88 / 63 + 8, by = cen.y + cen.h + (o ? 22 : 12); // le tapis : cartes de mw de large, bande de by à by + bh
      if (nTap && t >= t4 - 0.1 && t < t4 + dTap + 0.5) {
        const inn = tap.querySelector('.scn-tapis-in');
        if (!inn.childElementCount) { const bon = A.cartes.findIndex(x => x.key === CTR.key); const L2 = A.cartes.slice(); if (bon > 0) L2.push(L2.splice(bon, 1)[0]); else if (bon === 0) L2.push(L2.shift()); A.bon = L2.length - 1; inn.innerHTML = L2.map(x => { try { const l = imgOrder(x, PKM ? prefLang(x) : 'x')[0]; return `<img src="${l ? imgUrl(x, l, 'low') : ''}" alt="">`; } catch (e) { return '<img alt="">'; } }).join(''); }
        const mg = o ? 10 : 6, bw = o ? Math.min(rect(m).width - 40, 420) : rect(mid || m).width + 8;
        const bx = cen.x + cen.w / 2 - bw / 2;
        const kIn = cl(t, t4 - 0.1, t4 + dTap), kOut = E.io(cl(t, t4 + dTap + 0.05, t4 + dTap + 0.45));
        Object.assign(tap.style, { display: 'block', left: bx + 'px', top: by + 'px', width: bw + 'px', height: bh + 'px' });
        inn.querySelectorAll('img').forEach(i => { i.style.width = mw + 'px'; i.style.height = (mw * 88 / 63) + 'px'; }); inn.style.gap = mg + 'px';
        const xFin = bw / 2 - mw / 2 - A.bon * (mw + mg), xDeb = bw + 20;
        inn.style.transform = `translate(${L(xDeb, xFin, 1 - Math.pow(1 - kIn, 5)).toFixed(1)}px, ${(4 + kOut * bh).toFixed(1)}px)`;
        const cad = tap.querySelector('.scn-tapis-cadre'), kR = E.out(cl(t, t4 + dTap - 0.2, t4 + dTap + 0.15));
        Object.assign(cad.style, { display: kR > 0 && kOut < .5 ? 'block' : 'none', left: (bw / 2 - mw / 2 - 3) + 'px', top: (1 + kOut * bh) + 'px', width: (mw + 6) + 'px', height: (mw * 88 / 63 + 6) + 'px' });
        const rc = cad.querySelector('rect'); rc.setAttribute('width', mw + 6); rc.setAttribute('height', mw * 88 / 63 + 6); rc.setAttribute('stroke-dashoffset', 100 * (1 - kR));
      } else tap.style.display = 'none';
      const tFlip = t4 + dTap, kFlip = trouve ? E.io(cl(t, tFlip, tFlip + 0.6)) : 0;
      const bImg = cp.querySelector('.scn-cp-b img'), off = q(o ? '.scn-carte .mc-art img' : '.scn-mid-art img');
      if (off && bImg.getAttribute('src') !== off.currentSrc && off.currentSrc) bImg.src = off.currentSrc || off.src;
      // ordinateur : la carte se range à côté de son nom
      const tRange = tFlip + 1.45, th = o && q('.scn-carte .mc-art');
      if (o && trouve && th) { const a = rect(th), kG = E.io(cl(t, tRange, tRange + 0.7)); R = { x: L(R.x, a.left, kG), y: L(R.y, a.top, kG), w: L(R.w, a.width, kG), h: L(R.h, a.height, kG) }; }
      const tPose = o ? tRange + 0.7 : tFlip + 1.45; // la copie laisse la place aux vrais éléments
      const pasSure = !trouve && A.tR != null, kPop = pasSure ? E.io(cl(t, t4, t4 + 0.3)) : 0;
      const vis = t >= 0.4 && (trouve ? t < tPose : !pasSure || kPop < 1) && !(A.tR != null && !trouve && !lecture);
      Object.assign(cp.style, { display: vis ? 'block' : 'none', left: R.x + 'px', top: R.y + 'px', width: R.w + 'px', height: R.h + 'px' });
      cpIn.style.transform = `rotateY(${(kFlip * 180).toFixed(1)}deg) rotateZ(${((1 - kF) * -3).toFixed(2)}deg) scale(${(1 - kPop).toFixed(3)})`;
      // la coche : un point vert, il grandit, puis le ✓ se dessine
      if (ap) A.att = t; // édition pas encore vérifiée : le ✓ attend la réponse
      const tC = Math.max(tFlip + 0.6, A.att || 0), kDot = E.out(cl(t, tC, tC + .15)), kGrow = E.out(cl(t, tC + .15, tC + .4)), kDraw = E.io(cl(t, tC + .4, tC + .8));
      const sz = o ? L(26, 20, E.io(cl(t, tRange, tRange + 0.7))) : 26;
      if (trouve && !ap && kDot > 0 && t < tPose) { Object.assign(coche.style, { display: 'block', left: (R.x + R.w - sz * .7) + 'px', top: (R.y + R.h - sz * .7) + 'px', width: sz + 'px', height: sz + 'px' }); coche.querySelector('circle').setAttribute('r', (kDot * 3 + kGrow * 9).toFixed(2)); coche.querySelector('path').setAttribute('stroke-dashoffset', 100 * (1 - kDraw)); } else coche.style.display = 'none';
      // 5. les vrais éléments : cachés sous la copie, puis en bulles l'une après l'autre
      const cacheTant = (el, cond) => { if (el) el.style.visibility = cond ? 'hidden' : ''; };
      cacheTant(th, trouve && t < tPose); const milieu = mid && mid.querySelector('.scn-mid-art'); if (pasSure) montre(milieu, cl(t, t4 + 0.25, t4 + 0.8), '50% 50%'); else cacheTant(milieu, t < tPose);
      app.querySelectorAll('.scn-coche').forEach(e => cacheTant(e, t < tPose));
      app.querySelectorAll('.scn-lect > *').forEach(e => cacheTant(e, true));
      const t0b = trouve ? (o ? tRange + 0.6 : A.vite ? tFlip + 0.35 : tFlip + 0.9) : (A.tR != null ? t4 : 1e6), d0 = o ? 0.1 : 0.15;
      const items = [];
      if (o) items.push(...m.querySelectorAll('.mc-row > .stack > *')); // pas la ligne entière : la place de la vignette se mesure (th), la carte s'y range d'un seul mouvement
      else if (mid) items.push(...mid.querySelectorAll('.scn-mid-non, .scn-mid-nom > *'), ...app.querySelectorAll('.scn-faces > .scn-leg > *'));
      items.push(...m.querySelectorAll('.scn-ex > .stack > *'), ...m.querySelectorAll('.scn-ajout > *'));
      if (!trouve) items.push(...[...m.children].filter(e => !e.classList.contains('mc-row')));
      if (go) items.splice(o ? items.length : 0, 0, ...go.children); // « Analyse poussée », carte pas reconnue
      items.forEach((el, i) => montre(el, cl(t, t0b + d0 + i * 0.11, t0b + d0 + 0.55 + i * 0.11), o && el.matches('.scn-ajout > *') ? '50% 50%' : !o && el.closest('.scn-mid') ? '50% 50%' : '0% 50%'));
      /* Les boutons du bas restent collés aux photos tant que rien ne se voit dessous. La place des infos est déjà réservée (cache) : ils
         descendent un peu pour le tapis des cartes proches, puis jusqu'à leur place juste avant les premières lignes ; sur téléphone,
         le bloc du dessous se déplie derrière eux. y : le chemin parcouru sous les photos. */
      const bas = Math.max(rect(r).bottom, rect(v).bottom), cache = o ? (go ? rect(go).height + 12 : 0) : rect(f).bottom - bas;
      const tT = Math.max(t4 - 0.4, A.tR || 0), tB = Math.max(t0b - 0.35, A.tR || 0);
      const y = L(!o && nTap ? Math.max(0, by + bh - bas) * E.io(cl(t, tT, tT + 0.35)) : 0, cache, E.io(cl(t, tB, tB + 0.75)));
      suivants().filter(e => e !== go).forEach(e => { e.style.translate = cache - y > .4 ? `0 ${(y - cache).toFixed(1)}px` : ''; }); // translate, pas transform : s'ajoute au glissement d'aide-photo.js
      if (!o && m.offsetHeight) { const b = rect(m), vu = y - (b.top - bas); m.style.visibility = vu > 0 ? '' : 'hidden'; m.style.clipPath = b.height - vu > .4 ? `inset(0 0 ${(b.height - vu).toFixed(1)}px round var(--radius))` : ''; }
      const tFin = Math.max(t0b + d0 + 0.6 + items.length * 0.11, tPose) + 0.1;
      if (A.tR == null ? t > 15 : t > tFin && t > 1.4) { stop(); return false; }
      return true;
    }
    return { avant, apres, stop, finie, neuve };
  })();

  /* ---------- Branchement dans l'appli ---------- */
  ecran(function () {
    if (SC.gel && Date.now() - SC.gel < 15000 && route() === 'centrage' && document.querySelector('[data-scverso]')) return true; // voir data-scverso
    // #/analyse devient #/centrage au premier rendu (app.js) : « Analyser la carte » = #/centrage en mode analyser
    const r = route(), ana = r === 'analyse' || r === 'analysis' || (r === 'centrage' && CTR.mode === 'analyser');
    if (CTR.scan && !['scanner', 'centrage', 'analyse', 'analysis', 'ma-carte', 'reglages'].includes(r)) { CTR.scan = false; SC.suite = ''; }
    if (r === 'scanner') SC.suite = ''; // revenu au Scanner : on redemandera
    if (r === 'scanner' && typeof DB !== 'undefined' && DB) {
      // Photo choisie sur la page « Scanner une carte » (centrage-depot.js) : elle devient le recto d'une nouvelle carte
      if (param('partage') === 'page' && 'caches' in window) {
        history.replaceState(null, '', '#/scanner'); neuf('');
        caches.open('callit-partage').then(c => c.match('photo').then(res => res && res.blob().then(b => { c.delete('photo'); charger('recto', new File([b], 'photo.jpg', { type: b.type || 'image/jpeg' })); }))).catch(() => {});
      }
      const key = param('carte'); if (key && key !== CTR.key) neuf(key); else if (key) SC.fixe = key;
      if (R().fermer) R().fermer(); // calage laissé par un retour arrière : on le rouvre avec « Recadrer »
      SC.recal = ''; if (SC.traits && CTR.img === SC.traits) CTR.okd.add(SC.traits); SC.traits = ''; CTR.mode = 'scanner';
      const q = document.getElementById('agq'), val = q && q.value, focus = q && document.activeElement === q;
      const avant = ECART.avant(), aide = window.CallItAidePhoto && CallItAidePhoto.passage(); app.innerHTML = view(); ECART.apres(avant); if (aide) aide(); document.title = T('Analyser une carte') + ' · CallIt!';
      const q2 = document.getElementById('agq'); if (q2 && val) { q2.value = val; if (typeof agSearch === 'function') agSearch(val); } if (q2 && focus) q2.focus();
      if (!SC.vu) { SC.vu = true; if (window.CallItEtape) CallItEtape('parcours/1-scanner-ouvert'); }
      if (SC.lireApres) { const f = SC.lireApres; SC.lireApres = null; if (SC.files.recto === f && imgOf('recto')) setTimeout(() => lireCarte(f), 0); }
      return true;
    }
    // Retour de « Traits » : contours validés (ou une autre photo) → retour au Scanner
    if (SC.traits && r === 'centrage') { if (CTR.img !== SC.traits || CTR.okd.has(SC.traits)) { SC.traits = ''; if (typeof goingBack !== 'undefined') goingBack = true; history.back(); return true; } }
    else if (SC.traits && r !== 'centrage') { if (!CTR.okd.has(SC.traits)) CTR.okd.add(SC.traits); SC.traits = ''; }
    if (ana) {
      // Retour du calage ouvert depuis cet écran
      if (SC.recal && !(R().ouvert && R().ouvert()) && SC.direct && R().vientDeValider && R().vientDeValider() && CTR.img) {
        SC.recal = ''; SC.direct = ''; CTR.scan = true; CTR.okd.delete(CTR.img);
        location.replace('#/centrage' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''));
        // La carte se lit pendant qu'on vérifie les bordures : son nom et sa cote arrivent sur « Ton centrage »
        if (SC.lireApres && SC.files.recto === SC.lireApres) { const fl = SC.lireApres; SC.lireApres = null; setTimeout(() => lireCarte(fl), 300); }
        return true;
      }
      if (SC.recal && !(R().ouvert && R().ouvert())) { if (CTR.img) CTR.okd.add(CTR.img); SC.recal = ''; SC.direct = ''; if (typeof goingBack !== 'undefined') goingBack = true; history.back(); return true; }
      // « Analyser la carte » avant le résultat : les photos se prennent sur cet écran (une autre carte demandée : on repart de zéro)
      const key = param('carte'); if (key && CTR.key && key !== CTR.key) neuf(key);
      if (!SC.recal && !SC.lance && !(R().ouvert && R().ouvert())) {
        const lues = FACES.filter(ctrLue);
        if (!lues.length) { location.replace('#/scanner' + (key || CTR.key ? '?carte=' + encodeURIComponent(key || CTR.key) : '')); return true; }
        // La page de l'Analyse (app/analyse.js) s'ouvre sur une face lue ; ses traits comptent dans le centrage
        lues.forEach(f => CTR.okd.add(imgOf(f)));
        if (!lues.includes(CTR.side)) { face(lues[0]); return true; }
      }
    }
    return () => { // une fois l'écran dessiné
      if (r === 'centrage' && CTR.scan) setTimeout(relireCalee, 300);
      // Pendant le calage ouvert depuis le Scanner, et sur l'écran du centrage du parcours : la même barre, sous le titre
      const etapeCentrage = r === 'centrage' && CTR.scan && !CTR.lien && !CTR.repris && !['analyser', 'retouche'].includes(CTR.mode) && !(R().ouvert && R().ouvert());
      if (((ana && SC.recal && R().ouvert && R().ouvert()) || etapeCentrage) && !app.querySelector('.scn-prog')) {
        const top = app.querySelector('.top'); if (top) top.insertAdjacentHTML('afterend', `<div class="pad scn-prog-pad">${progres()}</div>`);
      }
    };
  });
  ecran(() => remet); // après chaque écran, celui-ci compris
  // Depuis le résultat du scan (« Analyser son état ») : la même photo devient le recto
  window.CallItScanner = {
    SC, neuf, photoDirecte, traits, analyser, imgOf, iaOk, lancer: scanner, suiteAnalyse, suiteVient: () => !SC.busy && suiteVient(), valide, etapes, calerAvant, choisirCarte, enLecture, rendDoux, langueDe,
    depuisScan(file, key) { neuf(key); location.hash = '#/scanner' + (key ? '?carte=' + encodeURIComponent(key) : ''); setTimeout(() => charger('recto', file), 80); },
  };
  if (route() === 'scanner' || (route() === 'centrage' && CTR.mode === 'analyser')) render();
})();
