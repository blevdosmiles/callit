/* CallIt! · « Analyser l'état » sur les photos d'une annonce eBay (23/12/2026, Jérémie : « pour analyser une annonce aussi je
   pense qu'on devrait donner la possibilité de faire un scan », puis « on fait juste une analyse des défauts et centrage »).
   Dans « Vérifier une annonce » (#/annonce, encheres.js), sous le centrage : la même analyse que « Scanner une carte »
   (CallItIA.bords), sur le recto et le dos déjà redressés par centreAuto (annonce-photos.js), avec le même écran d'attente.
   - Les défauts, l'état vu et la note au mieux s'affichent ; la cote et « ton max » ne changent pas.
   - Les photos de l'annonce sont d'abord triées (CallItIA.photos) : recto, dos, angles, bords, surface, lumière de côté.
   - Réservé à CallIt! Pro.
   - Aucune photo n'est gardée ni diffusée (licence eBay) ; pour une enchère suivie, nos relevés restent jusqu'à 48 h après la fin (garde) ; pas de partage, pas de
     « Vérifier les défauts » (ses gros plans servent d'exemples). Le résultat vit le temps de la visite, dans ETATS (et avec l'enchère suivie : garde, remet).
   - Ce qu'une photo d'annonce ne peut pas montrer est écrit « Non vérifiable », jamais « propre ».
   Fichier séparé de app.js : il réutilise ses fonctions (F, esc, toast, ctrEtat, ctrLimite, ctrZoomBg…). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof ctrZoomBg !== 'function') return;

  const ETATS = new Map(); // annonce + carte → { wait } | { err } | { faces: [{ face, f, j }] }
  const cle = (a, c) => a.id + '|' + c.key;
  const FACES = ['recto', 'verso'], F0 = F; // F0 : la langue de l'écran ; l'image partagée passe la sienne à zones, mot et centre
  /* Largeur de la carte sur la photo d'origine, en pixels. Sous COINS_PX, un coin abîmé peut sembler net : à 500 à 950 px de large,
     les coins de cartes annoncées abîmées ressortaient sans défaut (5 annonces, 15/12/2026). Sous PETITE, les bords non plus
     (même seuil que ctrPetite d'app.js). */
  const COINS_PX = 1000, PETITE = 350;
  const FLOU = 0.5; // photo dont la netteté est sous la moitié de celle d'une autre photo de la même face

  const pretes = R => R && R !== 'wait' ? FACES.filter(k => R[k] && R[k].ok) : [];
  const resultat = (a, c) => { const e = a && c && ETATS.get(cle(a, c)); return e && e.faces ? e : null; };

  /* Ouvert à tout compte depuis le 29/12/2026 (Jérémie : « si on donne accès à des scans, on donne accès à des scans »), avant réservé
     au Pro : l'analyse prend les mêmes crédits qu'au Scanner, 10 et 10 de plus par photo au-delà de 2. L'appareil qui a sa propre clé y a droit aussi. */
  const relais = () => !!(CallItIA.relais && CallItIA.relais()), offre = () => (window.CallItCredits && CallItCredits.etat() || {}).offre;
  /* Le droit aux lectures et l'offre d'un membre sans clé sur l'appareil. Ils peuvent ne pas être encore connus en arrivant sur
     l'annonce : sans cette demande, un Pro passait pour un compte gratuit (24/12/2026). */
  const cleIci = () => CallItIA.ready() && !relais(), inconnu = () => !!me && !cleIci() && !!window.CallItCredits && (!relais() || !offre());
  async function droits() {
    if (!relais() && CallItIA.rafraichir) await CallItIA.rafraichir();
    if (!offre()) await CallItCredits.statut().catch(() => null);
  }
  const membre = () => cleIci() || !!me;
  const PLUS = 8; // photos en plus du recto et du dos, au plus
  const demande = a => { const n = a.photos.length; return { faces: n > 1 ? 2 : 1, photos: Math.max(0, Math.min(PLUS, n - 2)) }; };

  /* Chaque photo de l'annonce à sa place : recto, dos, autres photos de la carte entière, gros plans (angles, bords, surface).
     Le recto et le dos trouvés sur l'appareil restent s'ils sont confirmés ; un dos raté (bois sombre, présentoir) est retrouvé ici,
     et un contour qui coupe la carte est refait (Noctali sur un présentoir, 23/12/2026 : bas de la carte perdu, 35/65 affiché).
     Renvoie { recto: { lum, gros, coins, cote }, verso } ; R est corrigé sur place (mêmes chiffres de centrage à l'écran). */
  async function ranger(a, c, R) {
    const vide = () => ({ lum: [], gros: [], coins: new Set(), cote: false }), P = { recto: vide(), verso: vide() }, A = window.CallItAnnonce;
    const entiere = async (f, face) => !await CallItIA.coupee(f.url, f.L, refIA(c, face)), surs = {};
    pretes(R).forEach(k => { surs[k] = entiere(R[k], k); });
    const urls = a.photos.slice(0, PLUS + 2), srcs = await Promise.all(urls.map(u => A.blobDe(u).then(b => URL.createObjectURL(b)).catch(() => '')));
    P.fini = () => srcs.forEach(u => u && URL.revokeObjectURL(u));
    const seul = a.photos.length <= pretes(R).length, tri = seul ? [] : await CallItIA.photos(srcs) || [];
    const presDe = face => tri.filter(p => p.vue === 'gros_plan' && p.face === face);
    // Coins à demander quand le contour n'est pas trouvé tout seul : ce que les lectures payées laissent (2 par face + 1 par photo en plus), une fois chaque face lue
    let reste = demande(a).faces * 2 + demande(a).photos - (seul ? 0 : 1) - demande(a).faces;
    // Pose une photo entière comme recto ou dos ; q : ses coins, s'ils sont connus. Refusée si le contour coupe la carte
    const poser = async (face, i, q) => { const m = await A.mesureFace(urls[i], face, c.key, q); if (!m.ok || !await entiere(m, face)) return false; R[face] = Object.assign({ i }, m); return true; };
    const parCoins = async (face, i) => { if (reste < 1 || !srcs[i]) return false; reste--; const r = await CallItIA.coins(srcs[i]).catch(() => null); return !!(r && r.q) && poser(face, i, r.q); };
    for (const face of FACES) {
      const ent = tri.filter(p => p.vue === 'entiere' && p.face === face), avant = R[face], vue = avant && tri.find(p => p.i === avant.i);
      const faux = !!vue && (vue.vue !== 'entiere' || !!vue.face && vue.face !== face); // la photo gardée n'est pas cette face
      if (!(avant && avant.ok && !faux && await surs[face])) {
        const essais = [...new Set([...(avant && avant.ok && !faux ? [avant.i] : []), ...ent.filter(p => p.droite).map(p => p.i)])];
        let mis = false;
        for (const i of essais) if (!(avant && avant.i === i) && await poser(face, i)) { mis = true; break; }
        if (!mis && essais.length) mis = await parCoins(face, essais[0]);
        if (!mis) R[face] = avant && !faux ? { i: avant.i, ok: false } : ent.length ? { i: ent[0].i, ok: false } : face === 'recto' ? { i: 0, ok: false } : undefined;
      }
      if (!R[face] || !R[face].ok) continue;
      // Les autres photos entières, mesurées elles aussi. Une photo deux fois moins nette qu'une autre passe derrière et ne sert qu'aux plis
      const mes = []; for (const p of ent.filter(p => p.i !== R[face].i && p.droite).sort((x, y) => y.cote - x.cote).slice(0, 2)) mes.push([p, await A.mesureFace(urls[p.i], face, c.key)]);
      const mieux = mes.filter(([, m]) => m.ok && m.net * FLOU > R[face].net).sort((x, y) => y[1].net - x[1].net)[0];
      if (mieux && await entiere(mieux[1], face)) { const vieux = R[face]; R[face] = Object.assign({ i: mieux[0].i }, mieux[1]); mes.splice(mes.indexOf(mieux), 1, [tri.find(p => p.i === vieux.i) || { i: vieux.i }, vieux]); }
      const floue = m => m.ok && m.net < R[face].net * FLOU;
      const la = tri.find(p => p.i === R[face].i); if (la && la.cote) P[face].cote = true;
      const pres = presDe(face);
      pres.forEach(p => { if (/^[hb][gd]$/.test(p.ou)) P[face].coins.add(p.ou); });
      // Avec des gros plans, les autres photos entières partent avec eux ; sinon chacune est lue seule, posée comme la première
      if (pres.length) P[face].gros = [...pres.map(p => ({ url: srcs[p.i], q: null, ou: p.ou })), ...mes.map(([p, m]) => floue(m) ? { url: srcs[p.i], q: null, flou: true } : { url: srcs[p.i] })];
      else P[face].lum = mes.filter(([, m]) => m.ok).map(([p, m]) => ({ url: m.url, plis: floue(m), cote: !!p.cote }));
      if (mes.some(([p, m]) => p.cote && (pres.length || m.ok))) P[face].cote = true;
    }
    /* La surface agrandie prend une lecture de plus par face. Si les lectures payées ne suffisent pas, une photo entière de plus,
       sans lumière de côté, laisse sa place ; sinon la face garde ses rayures comptées comme avant. */
    const ks = pretes(R); reste -= ks.reduce((n, k) => n + P[k].lum.length, 0);
    for (const k of ks) { if (reste < 1) { const i = P[k].lum.findIndex(x => !x.cote); if (i >= 0) { P[k].lum.splice(i, 1); reste++; } } if (reste > 0) { P[k].surface = true; reste--; } }
    return P;
  }

  async function lancer(a, c, R, retour, redessine) {
    const k = cle(a, c), deja = ETATS.get(k); if (!R || R === 'wait' || !window.CallItIA || deja && (deja.wait || deja.faces)) return;
    if (inconnu()) { ETATS.set(k, { wait: true }); redessine(); await droits(); }
    if (!membre()) { ETATS.set(k, { pro: true, retour }); redessine(); return; }
    if (!CallItIA.ready()) { ETATS.delete(k); redessine(); toast(F('Analyse impossible pour le moment : réessaie dans un moment.')); return; }
    choix = null; delete document.body.dataset.aeK; ETATS.set(k, { wait: true }); redessine();
    const D = demande(a), q = window.CallItCredits ? await CallItCredits.analyse({ mode: CallItIA.mode ? CallItIA.mode() : 'rapide', photos: D.photos, faces: D.faces }).catch(() => ({ ok: false, raison: 'reseau' })) : { ok: true };
    if (q && q.ok === false) { ETATS.delete(k); redessine(); toast(q.raison === 'connexion' ? F('Connecte-toi pour l’analyse complète : le compte est gratuit.') : CallItCredits.refus(q)); return; }
    if (window.goatcounter && goatcounter.count) try { goatcounter.count({ path: 'annonce/analyse-etat', title: 'Analyser l’état d’une annonce', event: true }); } catch (e) { /* stats facultatives */ }
    const At = window.CallItAttente; let P = null, lus = [];
    // La carte part en analyse dès le toucher (24/12/2026, Jérémie : « je ne vois pas bien l'étape de l'analyse ») : avant, la page
    // restait figée pendant le tri des photos. Refermé entre-temps : l'analyse continue, l'écran ne se rouvre pas.
    const ici = () => location.hash.startsWith('#/annonce'), ecran = (ks, plus) => At.ouvrir(Object.assign({ devant: ks[0], hors: true, cle: c.key, faces: Object.fromEntries(ks.map(f => [f, { img: R[f].url, L: R[f].L, lr: R[f].lr, tb: R[f].tb, ec: !!R[f].ec }])) }, plus));
    let tot = false;
    try {
      if (At && ici() && pretes(R).length) { tot = true; ecran(pretes(R), { pre: true, dit: 'Lecture des photos…' }); await At.parti(); }
      P = await ranger(a, c, R);
      const ks = pretes(R), la = ici() && (!tot || At.davance());
      if (tot && !ks.length) At.fermer();
      if (At && la && ks.length) { ecran(ks).catch(() => At.fermer()); await At.parti(); }
      lus = await Promise.all(ks.map(async face => {
        const f = R[face], p = P[face], o = { carte: finitionIA(c, face), ref: refIA(c, face), passage: true, surface: p.surface };
        if (p.gros.length) o.gros = p.gros; else if (p.lum.length) o.lum = p.lum;
        let r = await CallItIA.bords(f.url, face, f.L, o).catch(() => null);
        // Réponse sans aucune note : c'est un échec, pas une carte sans défaut
        if (r && !r.err && r.j && r.j.visible !== false && !['coins', 'bords', 'surface'].some(x => +(r.j.notes || {})[x] >= 1)) r = { err: F('Analyse impossible pour le moment : réessaie dans un moment.') };
        if (At) At.fin(f.url, r);
        return { face, f, coins: p.coins, cote: p.cote, j: r && !r.err && r.j && r.j.visible !== false ? r.j : null, err: r && r.err };
      }));
    } catch (e) { if (At) At.fermer(); } finally { if (P && P.fini) P.fini(); if (CallItIA.ticket) CallItIA.ticket(null); }
    // Un trait vu au même endroit des deux côtés est un pli, comme pour une carte scannée (CallItIA.deuxFaces)
    const faces = CallItIA.deuxFaces(lus.filter(x => x.j).map(x => Object.assign({ L: x.f.L }, x)));
    ETATS.set(k, faces.length ? { faces } : { err: !lus.length ? F('La carte n’est pas entière sur les photos de l’annonce.') : (lus.find(x => x.err) || {}).err || F('Photo pas assez nette pour l’analyse.') });
    if (At && At.apres) At.apres(redessine); else redessine();
  }

  /* Quatre notes sur 10 : centrage (grille Beckett, bgsCentrage), coins, bords, surface. Depuis le 30/12/2026, coins et surface prennent
     directement leur niveau PSA (PSA_PLAF, live.js), comme les bords : la note la plus basse et « PSA … au mieux » disent la même chose.
     Avant, une table Beckett à côté (coins « effilochés » 5,5 pour un PSA 6, surface rayée 6 pour un PSA 5) faisait deux échelles. */
  const SOUS = ['centrage', 'coins', 'bords', 'surface'];
  const N_PLI = { leger: 4, net: 2, plusieurs: 1 }; // 4 pli très fin, 2 pli visible
  const niveau = (j, k) => { // plafond du critère, sur l'échelle des niveaux ; sans niveau, d'après sa note sur 5
    const v = j.plaf_vote, kk = k + '_niveau', n = j[kk];
    if (v && v.caps && v.lab && v.caps[kk] != null && v.lab[kk] === n) return +v.caps[kk];
    if (n) return CallItPSA.PLAF[kk][n] || 10;
    return { 5: 10, 4: 8, 3: 7, 2: 5, 1: 3 }[Math.round(+(j.notes || {})[k])] || 10;
  };
  /* Notes entières (30/12/2026, Jérémie : « pourquoi 4,5 et pas 4 ou 5 ? », puis « 9,5 genre si y a un point blanc, ou micro rayure aussi ») :
     arrondies vers le bas ; 9,5 reste pour le centrage presque parfait et pour un seul défaut minuscule sur la face. */
  const entier = n => n === 9.5 ? 9.5 : Math.floor(n);
  const seulPoint = (j, k) => !(j.corr || {})[k] && CallItPSA.pointSeul(j.zones_lues) === k;
  function sousFace(j, face) {
    const coins = seulPoint(j, 'coins') ? 9.5 : niveau(j, 'coins'), bords = seulPoint(j, 'bords') ? 9.5 : niveau(j, 'bords');
    const lue = (j.corr || {}).surface ? null : j.surface_lue /* surface corrigée par le propriétaire : son niveau compte */, ta = String(j.taches || ''), dg = String(j.degats || '');
    let surface = Math.min(lue ? lue.avant : niveau(j, 'surface'), lue ? lue.note : 10, N_PLI[j.plis] || 10);
    if (ta === 'nette' || ta === 'legere' && !(CallItPSA.tacheDouteuse && CallItPSA.tacheDouteuse(j))) surface = Math.min(surface, face === 'verso' ? (ta === 'nette' ? 4 : 7) : ta === 'nette' ? 3 : 5);
    surface = Math.min(surface, CallItPSA.PLAF.degats[dg] || 10, j.mk === true ? 4 : 10);
    if (surface === 10 && (j.raye_doute || (Array.isArray(j.zones) ? j.zones : []).some(z => z && z.critere === 'surface'))) surface = 9.5; // une micro-rayure ou un petit point, à vérifier
    return { coins: entier(coins), bords: entier(bords), surface: entier(surface) };
  }
  // Sous-notes de l'annonce : la moins bonne des faces lues. null : la photo ne permet pas de juger ce critère
  function sousNotes(e, R) {
    const l = e.faces.map(x => sousFace(x.j, x.face)), pire = r => r && r.ok ? Math.max(r.lr, 100 - r.lr, r.tb, 100 - r.tb) : null, f = pire(R && R.recto), v = pire(R && R.verso);
    const s = { centrage: f == null && v == null ? null : entier(bgsCentrage(f, v)) }; ['coins', 'bords', 'surface'].forEach(k => { s[k] = constat(e, k).nonVu ? null : Math.min(...l.map(x => x[k])); });
    return s;
  }
  /* La note CallIt! : la plus basse des 4 notes (30/12/2026, Jérémie), comme PSA où le pire défaut décide. Avant, une règle tirée de Beckett
     l'arrondissait vers le haut (5 à côté de « PSA 3 à 4 »). Un centrage à 9,5 (55/45) ne la baisse pas : PSA l'accepte pour un 10. */
  const pese = (k, n) => k === 'centrage' && n === 9.5 ? 10 : n;
  function finale(s) { const l = SOUS.filter(k => s[k] != null).map(k => pese(k, s[k])); return l.length ? Math.min(...l) : null; }
  const chiffre = n => n.toLocaleString(LOCALE);
  /* La note au mieux : la plus basse entre celle des sous-notes, l'état choisi et, si une seule face a été lue, 8 (CTR_UNE_FACE).
     Renvoie null tant que l'analyse n'est pas faite. */
  function note(a, c, R, maxEtat, etat) {
    const e = resultat(a, c); if (!e) return null;
    const s = sousNotes(e, R), bas = SOUS.filter(k => s[k] != null).sort((x, y) => pese(x, s[x]) - pese(y, s[y]))[0], seule = e.faces.length < 2;
    const l = [[finale(s), F({ centrage: 'limitée par le centrage', coins: 'limitée par les coins', bords: 'limitée par les bords', surface: 'limitée par la surface' }[bas])], [maxEtat, F('limitée par l’état {0}', etat)], [seule ? CTR_UNE_FACE : 10, F(e.faces[0].face === 'recto' ? 'Côté arrière non vu' : 'Côté avant non vu')]];
    const n = Math.min(...l.map(x => x[0])), p = l.find(x => x[0] === n);
    const ps = psa(e, R); return { v: n, n: chiffre(n), why: n >= 10 ? '' : p[1], psa: ps ? psaTxt(ps) : '', psaHi: ps ? ps.hi : 10 };
  }

  // Avec des gros plans, la réponse n'a pas de code de défaut : il se lit dans son texte (« pli vertical », « rayures fines »)
  function sorte(z) {
    if (CTR_TYPES_DEF[z.type]) return z.type;
    const t = String(z.quoi && z.quoi.fr || z.quoi || '').toLowerCase();
    return /vérifier/.test(t) ? 'doute' : /\bpli/.test(t) ? 'pli' : /ray|trait|griff/.test(t) ? 'ray' : /tache/.test(t) ? 'tache' : /déchir|trou|manqu/.test(t) ? 'degat' : z.critere === 'surface' ? '' : 'usure';
  }
  // Les défauts d'un critère, au format des vignettes d'app.js (ctrZoomBg, ctrRond, ctrZoomView)
  /* Les numéros des défauts d'une annonce, les mêmes sur la photo, dans la liste et sur les deux faces côte à côte (attente-analyse.js) :
     Coins, puis Bords, puis Surface, recto d'abord. Un coin, un bord ou un pli vu des deux côtés (en miroir, à 15 % près) garde un seul
     numéro. l : [{ face, L, j }]. Renvoie Map(défaut → { n, k, i }), i : sa place dans zones(e, k). */
  const NUM = new WeakMap();
  function numeros(l) {
    if (l[0] && NUM.has(l[0].j)) { const m = NUM.get(l[0].j); if (m.nb === l.length) return m.M; }
    const pts = [], M = new Map(), CR = ['coins', 'bords', 'surface'];
    l.forEach(({ face, L, j }) => (Array.isArray(j.zones) ? j.zones : []).forEach(z => { if (!z || !CR.includes(z.critere) || !isFinite(+z.x) || !isFinite(+z.y)) return; const k = z.critere;
      pts.push({ z, k, f: face === 'recto' ? 0 : 1, x: L ? (z.x - L[0]) / (L[3] - L[0]) * 100 : +z.x, y: L ? (z.y - L[4]) / (L[7] - L[4]) * 100 : +z.y }); }));
    pts.sort((a, b) => CR.indexOf(a.k) - CR.indexOf(b.k) || a.f - b.f || a.y - b.y || a.x - b.x);
    const pris = new Set(), lie = p => p.k !== 'surface' || p.z.type === 'pli';
    pts.filter(p => p.f && lie(p)).forEach(v => { const m = pts.filter(r => !r.f && lie(r) && r.k === v.k && !pris.has(r)).map(r => ({ r, d: Math.max(Math.abs(100 - v.x - r.x), Math.abs(v.y - r.y)) })).filter(o => o.d <= 15).sort((a, b) => a.d - b.d)[0]; if (m) { pris.add(m.r); v.jum = m.r; } });
    let n = 0; pts.forEach(p => { if (!p.jum) p.n = ++n; }); pts.forEach(p => { if (p.jum) p.n = p.jum.n; }); CR.forEach(k => pts.filter(p => p.k === k).sort((a, b) => a.n - b.n || a.f - b.f).forEach((p, i) => M.set(p.z, { n: p.n, k, i })));
    if (l[0]) NUM.set(l[0].j, { nb: l.length, M }); return M;
  }
  function zones(e, k, lg = UI, F = F0) {
    const deux = e.faces.length > 1, M = e.scan ? null : numeros(e.faces.map(x => ({ face: x.face, L: x.f.L, j: x.j }))), D = window.CallItDefauts, maj = t => t.replace(/^./, x => x.toUpperCase());
    return e.faces.flatMap(({ face, f, j }) => (Array.isArray(j.zones) ? j.zones : []).filter(z => z && z.critere === k && isFinite(+z.x) && isFinite(+z.y)).map(z => {
      const q = z.quoi && typeof z.quoi === 'object' ? String(z.quoi[lg] || z.quoi.fr || '') : '';
      // « Coin haut gauche : légèrement blanchi » : l'endroit en titre, ce qu'on y voit dessous (29/12/2026, Jérémie : « Usure blanche » à chaque ligne)
      const p = q.indexOf(' : ') > 0 ? q.split(' : ') : q.indexOf(': ') > 0 ? q.split(': ') : null, cote = deux ? ' · ' + F(face === 'recto' ? 'Avant' : 'Arrière') : '';
      const n = M ? (M.get(z) || {}).n : D && D.numero ? D.numero(f.url, k, +z.x, +z.y) : null;
      return { n, brut: q.replace(/^./, x => x.toUpperCase()), ou: maj(p ? p[0] : D && D.ou ? D.ou(+z.x, +z.y, null, F) : '') + cote, dit: maj(p ? p.slice(1).join(' : ') : q), k, face, img: f.url, x: +z.x, y: +z.y, t: Math.max(5, Math.min(20, +z.taille || 6)), type: sorte(z), large: !!z.large, cas: !!z.cas, q: q.replace(/^./, x => x.toUpperCase()) + (deux && q ? ' · ' + F(face === 'recto' ? 'Avant' : 'Arrière') : '') };
    })).sort((a, b) => (a.n || 0) - (b.n || 0)); // dans l'ordre des numéros ; à égalité, recto d'abord
  }
  const LAB = { surface: 'Surface', bords: 'Bords', coins: 'Coins', centrage: 'Centrage' };
  // Une seule échelle de couleur pour les 4 notes : une note plus basse n'est jamais plus douce qu'une plus haute
  const teinte = n => n >= 9 ? 'ok' : n >= 7 ? 'mid' : 'loss';
  // Le mot, la couleur et le chiffre d'un critère viennent tous de sa note sur 10
  function mot(k, n, zs, partout, F = F0) {
    const types = [...new Set(zs.map(z => z.type).filter(t => t && t !== 'doute' && t !== 'usure'))];
    if (k === 'surface') return types.length ? types.slice(0, 2).map(t => F(t === 'ray' && partout ? 'Rayures partout' : CTR_TYPES_DEF[t])).join(' · ') : partout ? F('Rayures partout') : F(n >= 9 ? 'À vérifier' : n >= 7 ? 'Légère usure' : n >= 5 ? 'Rayée' : 'Marquée');
    return F(n === 9.5 ? 'Un point blanc' : n >= 8 ? 'Points blancs' : n >= 5.5 ? 'Usés' : n >= 3.5 ? 'Abîmés' : 'Très abîmés');
  }
  const OEIL = '<svg class="ctr-pic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.600 5.100A9.800 9.800 0 0 1 12 5c5 0 8.500 4 9.500 7-.4 1.200-1.200 2.600-2.400 3.800M6.200 6.900C4.200 8.200 3 10.300 2.500 12c1 3 4.500 7 9.500 7 1.600 0 3-.4 4.300-1.100"/></svg>';
  /* Les 4 notes du compte rendu, en quatre cases : LES MÊMES pour une carte scannée (app.js, analyse complète) et une annonce (29/12/2026,
     Jérémie : « ça doit être le même scan tout le temps, sinon on risque d'avoir des problèmes lors des mises à jour »). Ne pas en refaire
     d'autres ailleurs. l : [{ k, lab, mot, cls, n, det }] ; det : ce que montre la case touchée (défauts entourés, chiffres du centrage).
     Au départ, la case de la note la plus basse est ouverte : c'est elle qui explique la note. */
  let choix = null; // case touchée par la personne ; '' : toutes fermées
  function cases(l) {
    const bas = l.filter(x => x.n != null && x.det).sort((x, y) => x.n - y.n)[0], on = choix != null && (choix === '' || l.some(x => x.k === choix && x.det)) ? choix : bas ? bas.k : '';
    document.body.dataset.aeK = on; // la carte ne montre que les défauts de cette case (encheres.css)
    const dedans = x => `${CTR_PICTO[x.k]}<span class="ae-t">${x.lab}</span><b>${x.n == null ? '–' : chiffre(x.n)}</b><span class="ae-m">${x.mot}</span>`;
    return `<div class="ae-4">${l.map(x => x.det ? `<button type="button" class="ae-k ${x.cls}" data-ae-case="${x.k}" aria-expanded="${x.k === on}">${dedans(x)}</button>` : `<div class="ae-k ${x.cls}">${dedans(x)}</div>`).join('')}</div>`
      + l.filter(x => x.det).map(x => `<div class="ae-d" data-ae-det="${x.k}"${x.k === on ? '' : ' hidden'}>${x.det}</div>`).join('');
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-ae-case]'); if (!b) return;
    const box = b.closest('.ae'), k = b.getAttribute('aria-expanded') === 'true' ? '' : b.dataset.aeCase; choix = k; document.body.dataset.aeK = k;
    box.querySelectorAll('[data-ae-case]').forEach(x => x.setAttribute('aria-expanded', String(x.dataset.aeCase === k)));
    box.querySelectorAll('[data-ae-det]').forEach(x => { x.hidden = x.dataset.aeDet !== k; });
    document.dispatchEvent(new CustomEvent('callit:case', { detail: { k } })); // la carte suit : encheres.js pour une annonce, defauts.js pour un scan
  });
  /* Le centrage sur la carte (29/12/2026, Jérémie : « un petit truc qui fait comprendre sur la carte où est-ce que c'est ») : les quatre
     marges, la plus large de chaque sens en couleur, avec sa part. carte : L ramené à la carte seule (elle remplit le cadre). */
  function marges(f, face, carte) {
    if (!f || !Array.isArray(f.L) || f.L.length !== 8 || !(f.lr > 0)) return '';
    const L = carte ? f.L.map((v, i) => { const [a, b] = i < 4 ? [f.L[0], f.L[3]] : [f.L[4], f.L[7]]; return (v - a) / (b - a) * 100; }) : f.L, P = v => v.toFixed(2) + '%';
    // e-Card : haut comparé à droite, gauche comparée à bas
    const v = f.ec ? { h: f.lr, d: 100 - f.lr, g: f.tb, b: 100 - f.tb } : { g: f.lr, d: 100 - f.lr, h: f.tb, b: 100 - f.tb };
    const cl = x => { const w = Math.max(x, 100 - x), t = teinte(face === 'recto' ? bgsCentrage(w, null) : bgsCentrage(null, w)); return x > 50 ? ' w ' + t : ''; };
    const B = { g: [L[0], L[4], L[1], L[7]], d: [L[2], L[4], L[3], L[7]], h: [L[0], L[4], L[3], L[5]], b: [L[0], L[6], L[3], L[7]] };
    return ['g', 'd', 'h', 'b'].map(c => { const [x0, y0, x1, y1] = B[c]; return `<i class="ae-mb ${c}${cl(v[c])}" style="left:${P(x0)};top:${P(y0)};width:${P(x1 - x0)};height:${P(y1 - y0)}"><b>${v[c]}</b></i>`; }).join('');
  }
  // La face à montrer pour une case : celle qu'on voit si elle a de quoi, sinon l'autre ; pour le centrage, la moins bien centrée
  function faceDe(e, k, R, vue) {
    if (k === 'ctr') { const n = f => { const r = R[f], w = r && r.lr > 0 && r.ok !== false ? Math.max(r.lr, 100 - r.lr, r.tb, 100 - r.tb) : null; return w == null ? 11 : f === 'recto' ? bgsCentrage(w, null) : bgsCentrage(null, w); }, o = vue === 'recto' ? 'verso' : 'recto'; return n(o) < n(vue) ? o : vue; }
    const l = k ? [...new Set(zones(e, k).map(z => z.face))] : []; return !l.length || l.includes(vue) ? vue : l[0];
  }
  // Ce qu'un critère montre : ses défauts, sa note sur 5, rien de visible, ou une photo qui ne permet pas de le juger
  function constat(e, k) {
    const px = Math.min(...e.faces.map(x => +x.f.px || 0)), coinsVus = e.faces.every(x => +x.f.px >= COINS_PX || x.coins.size === 4);
    const zs = zones(e, k), ns = e.faces.map(x => Math.round(+(x.j.notes || {})[k])).filter(s => s >= 1 && s <= 5), s = ns.length ? Math.min(...ns) : 5;
    const cachee = k !== 'surface' && e.faces.some(x => Object.values(((x.j.zones_lues || {})[k]) || {}).includes('cache'));
    // 4 sans aucun défaut nommé ni pointé : la photo n'est pas assez nette pour un 5, rien n'a été vu (ctrPropre4, app.js)
    const rien = !zs.length && !(k === 'surface' && e.faces.some(x => x.j.raye_doute)) && (s >= 5 || s === 4 && !e.faces.some(x => ctrDefaut(x.j, k)));
    return { zs, s, rien, nonVu: rien && (cachee || k === 'coins' && !coinsVus || k === 'bords' && px < PETITE) };
  }
  /* Le centrage en mots (29/12/2026, Jérémie : « plutôt que 52/48, dire légèrement décentré à gauche »), les chiffres dans le détail.
     lr et tb : part de la bordure gauche et de celle du haut. Bordure gauche plus large = image décalée vers la droite. */
  function centre(l, F = F0) {
    const note = f => { const w = Math.max(f.lr, 100 - f.lr, f.tb, 100 - f.tb); return f.face === 'recto' ? bgsCentrage(w, null) : bgsCentrage(null, w); };
    const m = l.slice().sort((a, b) => note(a) - note(b))[0], n = note(m), large = Math.abs(m.lr - 50) >= Math.abs(m.tb - 50), cote = large ? (m.lr > 50 ? 0 : 1) : (m.tb > 50 ? 2 : 3);
    const mot = n >= 9 ? F('Bien centré') : F((n >= 7 ? ['Un peu à droite', 'Un peu à gauche', 'Un peu bas', 'Un peu haut'] : ['Décalé à droite', 'Décalé à gauche', 'Décalé vers le bas', 'Décalé vers le haut'])[cote]);
    const p = v => `${v}/${100 - v}`; if (m.ec) return { mot: n >= 9 ? mot : F('Décentré'), det: l.map(f => `<span class="ae-c"><b>${F(f.face === 'recto' ? 'Avant' : 'Arrière')}</b> ${f.ec ? `${F('haut/droite · gauche/bas')} ${p(f.lr)} · ${p(f.tb)}` : F('gauche/droite {0} · haut/bas {1}', p(f.lr), p(f.tb))}</span>`).join('') };
    return { mot, det: l.map(f => `<span class="ae-c"><b>${F(f.face === 'recto' ? 'Avant' : 'Arrière')}</b> ${F('gauche/droite {0} · haut/bas {1}', p(f.lr), p(f.tb))}</span>`).join('') };
  }
  function lignes(e, R) {
    const px = Math.min(...e.faces.map(x => +x.f.px || 0)), sn = sousNotes(e, R), out = []; let non = e.faces.every(x => x.cote) ? [] : ['Plis'], vu = false;
    if (sn.centrage != null) { // le chiffre montré est celui de la face qui donne la sous-note
      const c = centre(FACES.filter(k => R[k] && R[k].ok).map(k => ({ face: k, lr: R[k].lr, tb: R[k].tb, ec: R[k].ec })));
      out.push({ k: 'ctr', lab: F(LAB.centrage), mot: c.mot, cls: teinte(sn.centrage), n: sn.centrage, det: c.det });
    }
    ['coins', 'bords', 'surface'].forEach(k => {
      const { zs, s, rien, nonVu } = constat(e, k), n = sn[k];
      if (nonVu) { out.push({ k, lab: F(LAB[k]), mot: F('Pas visible'), cls: 'pv', n: null }); return; }
      if (!rien) {
        if (s < 5) vu = true; if (k === 'surface' && zs.some(z => z.type === 'pli')) non = [];
        out.push({ k, lab: F(LAB[k]), mot: mot(k, n, zs, e.faces.some(x => x.j.raye_partout)), cls: teinte(n), n, det: ctrZooms(zs, (z, i) => `data-ae-zoom="${k}" data-i="${i}"`) });
      } else out.push({ k, lab: F(LAB[k]), mot: F('Rien de visible'), cls: teinte(n), n });
    });
    FACES.forEach(k => { if (!e.faces.some(x => x.face === k)) non.push(k === 'recto' ? 'Avant' : 'Arrière'); });
    const nv = non.length ? `<div class="ae-non small">${OEIL}<span>${F('Non vérifiable : {0}', non.map(t => F(t)).join(', '))}</span></div>` : '';
    return { html: cases(out) + nv, vu, petite: px < PETITE };
  }
  /* Les défauts sur la photo, avec les mêmes cercles numérotés et le même œil que la carte du Scanner (defauts.js) ; un cercle ouvre
     le gros plan. L'œil les cache pour revoir les traits du centrage. */
  let caches = false;
  function reperes(a, c, face, f) {
    const e = resultat(a, c); if (!e) return '';
    const l = ['coins', 'bords', 'surface'].flatMap(k => zones(e, k).map((z, i) => ({ z, k, i })));
    return `<div class="ae-mg">${marges(f, face)}</div>` + l.map(x => x.z.face !== face ? '' : `<button type="button" class="dcar-p" data-k="${x.k}" data-ae-zoom="${x.k}" data-i="${x.i}" style="left:${x.z.x.toFixed(2)}%;top:${x.z.y.toFixed(2)}%" aria-label="${esc(F('Défaut n° {0}', x.z.n))}">${x.z.n}</button>`).join('')
      + `<button type="button" class="dcar-t" data-ae-oeil="1" aria-pressed="${!caches}" aria-label="${esc(F('Défauts'))}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>`;
  }
  const oeil = v => { caches = v == null ? !caches : v; };
  const suit = (a, c, R, k, vue) => { const e = resultat(a, c); return e ? faceDe(e, k, R, vue) : vue; };
  // La note PSA possible, à côté de la note CallIt! : la même fourchette que l'analyse d'une carte scannée (ctrNote)
  function psa(e, R) {
    const ctr = FACES.filter(k => R && R[k] && R[k].ok).map(k => R[k].psa).filter(v => v >= 1), ps = e.faces.map(x => x.j.psa).filter(p => Array.isArray(p) && p.length === 2 && p.every(v => v >= 1 && v <= 10));
    if (!ps.length) return null;
    const hi = Math.min(e.faces.length < 2 ? CTR_UNE_FACE : 10, ...ctr, ...ps.map(p => Math.max(...p))); return { hi, lo: Math.min(hi, ...ps.map(p => Math.min(...p))) };
  }
  const psaTxt = p => F('PSA {0} au mieux', p.hi); // une seule note (30/12/2026) : le bas de la fourchette n'était qu'une marge, sans défaut derrière

  let attendu = null; // compte dont les droits ont déjà été demandés depuis l'écran (une seule fois, le toucher redemande)
  // Le bloc sous le centrage : le bouton, puis le résultat. annonce : l'état écrit par le vendeur dans le titre ('' s'il ne dit rien)
  function bloc(a, c, ref, R, pastille, lit) {
    if (lit && window.CallItIA && !ref.gr) return `<div class="ae-go"><button type="button" class="btn small primary" data-ae-go="1" disabled>${F('Analyser l’état')}</button><span class="small">${F('Coins, bords, surface')}</span></div>`; // annonce en cours de lecture : sa place est déjà prise
    if (!window.CallItIA || !a || !a.id || ref.gr || !(a.photos || []).length) return '';
    const pose = !!R && R !== 'wait'; // le centrage d'abord, l'analyse ensuite : la place du bouton est déjà prise
    const e = ETATS.get(cle(a, c)) || {};
    if (!e.faces) {
      if (inconnu() && attendu !== me.id) { attendu = me.id; droits().then(() => { if (location.hash.startsWith('#/annonce')) render(); }); }
      const ok = membre(), cr = ok && relais() ? CallItCredits.cout('rapide', demande(a).photos) : 0;
      if (e.pro && !ok) return `<div class="ae-go"><span class="small">${F('Connecte-toi pour l’analyse complète : le compte est gratuit.')}</span><button type="button" class="btn small" data-ae-go="compte">${F('Me connecter')}</button></div>`;
      return `<div class="ae-go"><button type="button" class="btn small primary" data-ae-go="1"${e.wait || !pose ? ' disabled' : ''}>${F('Analyser l’état')}</button><span class="small"${e.err ? ' role="alert"' : ''}>${e.wait ? F('Lecture des photos…') : e.err ? esc(e.err) : cr ? F('Coins, bords, surface · {0} crédits', cr) : F(a.photos.length > 1 ? 'Sur les {0} photos : coins, bords, surface' : 'Coins, bords, surface', Math.min(a.photos.length, PLUS + 2))}</span></div>`;
    }
    const l = lignes(e, R), et = ctrEtat(e.faces.map(x => x.j)), vue = et && !(l.petite && !l.vu) ? pastille(et.code, et.k2) : '', dite = ref.cd ? pastille(ref.cd, ref.cd) : '';
    return `<div class="ae"><div class="ae-h"><b>${F('Analyse {0}', logo(17))}</b>${vue ? `<span class="small">${dite ? F('Annoncée {0} vue {1}', dite, vue) : F('Vue {0}', vue)}</span>` : ''}</div>${l.html}</div>`;
  }

  // Les 4 notes et la note CallIt!, gardées avec une enchère suivie (encheres.js) ; null : pas jugeable sur ces photos
  const quatre = (a, c, R) => { const e = resultat(a, c); return e ? sousNotes(e, R) : null; };

  /* L'analyse gardée avec une enchère suivie, 48 h après sa fin au plus (encheres.js) : nos relevés seulement (places, mots, notes),
     jamais la photo du vendeur. La page la redemande à eBay en rouvrant l'annonce. */
  const garde = (a, c) => { const e = resultat(a, c); return e ? JSON.parse(JSON.stringify(e.faces.map(x => ({ face: x.face, coins: [...x.coins], cote: x.cote, j: x.j })), (k, v) => typeof v === 'string' && /^(data|blob):/.test(v) ? undefined : v)) : null; };
  function remet(a, c, R, l) {
    if (resultat(a, c) || !Array.isArray(l) || !l.length || !l.every(x => R[x.face] && R[x.face].ok)) return;
    ETATS.set(cle(a, c), { faces: l.map(x => ({ face: x.face, f: R[x.face], coins: new Set(x.coins), cote: x.cote, j: x.j })) });
  }

  // L'analyse est proposée et pas encore faite
  const propose = (a, c, ref) => !!(window.CallItIA && a && a.id && !ref.gr && (a.photos || []).length && !resultat(a, c));

  // Une vignette touchée s'ouvre en grand
  function zoom(a, c, k, i) { const e = resultat(a, c); if (e) ctrZoomView(i, zones(e, k)); }

  // « Me connecter » : la personne revient sur la même annonce
  function compte(a, c) { const e = ETATS.get(cle(a, c)); save('retourConnexion', e && e.retour || '#/annonce'); ETATS.delete(cle(a, c)); acctVoir = true; location.hash = '#/reglages'; }

  window.CallItAnnonceEtat = { fait: (a, c) => !!resultat(a, c), bloc, propose, note, quatre, lancer, zoom, compte, finale, sousFace, cases, mot, teinte, centre, entier, garde, remet, zones, numeros, marges, faceDe, suit, psaTxt, reperes, oeil, caches: () => caches };
})();
