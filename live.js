/* CallIt! · Mode Live : la cote en une seconde pendant un live (eBay Live, Whatnot…).
   On trouve la carte (nom tapé, photo, ou capture de l'écran partagé), on choisit l'état ou la gradation, la cote s'affiche.
   Règle : on ne lit JAMAIS le live automatiquement. Chaque lecture d'écran part d'un clic de l'utilisateur,
   l'image reste sur l'appareil (lecture du texte faite sur place, sans serveur) et rien ne se connecte à eBay.
   Réutilise les fonctions de app/ (searchCards, matchScan, getOcr, eur, money…) et inscrit son écran (ecran, app/scan-lecture.js). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  /* ---------- Réglages propres au Live (gardés sur l'appareil) ---------- */
  const BLOCKS = [
    ['carte', 'La carte'], ['prix', 'Le prix'], ['live', 'Prix du live (comparer une enchère)'],
    ['courbe', 'La petite courbe'], ['collection', 'Dans ma collection']
  ];
  const L = Object.assign({ cond: 'NM', graded: false, grader: 'PSA', grade: '10', reverse: false, zone: null, bidZone: null, compact: false,
    blocks: BLOCKS.map(([id]) => [id, true]) }, load('live', {}));
  for (const [id] of BLOCKS) if (!L.blocks.some(b => b[0] === id)) L.blocks.push([id, true]);
  L.blocks = L.blocks.filter(b => BLOCKS.some(x => x[0] === b[0]));
  const saveL = () => save('live', L);
  /* Cartes vues (15/12/2026 : « un historique de 14 jours par compte ») : [{key, lang, t}]
     gardées 14 jours (les cartes en envie tant qu'elles y sont : le cœur = mes envies partout), rangées à part pour chaque compte connecté sur cet appareil. */
  const VU_JOURS = 14, VU_MAX = 60;
  const vuCle = () => 'liveRecent' + (typeof me !== 'undefined' && me && me.id ? ':' + me.id : '');
  const vuPropre = l => { const lim = Date.now() - VU_JOURS * 864e5; return (Array.isArray(l) ? l : []).filter(r => r && r.key && ((typeof wished === 'function' && wished(r.key)) || (r.t || 0) >= lim)).slice(0, VU_MAX); };
  let recentCle = null, recent = [];
  const vus = () => { const k = vuCle(); if (k !== recentCle) { recentCle = k; const old = load(k, null); recent = vuPropre((old == null && k !== 'liveRecent' ? load('liveRecent', []) : old || []).map(r => ({ ...r, t: r.t || Date.now() }))); } return recent; };
  const vusSave = () => { recent = vuPropre(recent); save(recentCle || vuCle(), recent); };
  const st = { alts: [], sid: null, key: null, lang: null, q: '', results: [], scan: null, livePrice: '', custom: false, picking: null };

  /* ---------- Estimation du prix ---------- */
  // Cardmarket donne une cote unique, surtout faite de ventes en très bon état (NM).
  // La décote par état est une RÈGLE GÉNÉRALE du marché, pas des ventes réelles : affichée comme « estimation ».
  // La table est dans app/ma-collection.js (OWN_COND_K) : la même sert à la valeur de la collection.
  const COND_K = OWN_COND_K;
  // Gradées : aucune vente gradée dans nos données pour l'instant. Fourchette large, présentée comme un ordre de grandeur.
  const GRADES = ['10', '9.5', '9', '8', '7', '6'];
  const GRADE_K = { '10': [2.5, 6], '9.5': [1.8, 3.5], '9': [1.3, 2.2], '8': [1, 1.5], '7': [0.8, 1.2], '6': [0.55, 1] };
  const GRADER_K = { PSA: 1, BGS: 1, CGC: 0.85, PCA: 0.6, 'AP Grading': 0.6, Autre: 0.6 };
  // Langue : la cote Cardmarket mélange toutes les langues. Écart habituel du marché européen par rapport à ce mélange :
  // l'anglais se vend plus cher, les langues moins demandées moins cher (écart plus fort sur les cartes anciennes).
  // RÈGLE APPROXIMATIVE, affichée comme estimation, en attendant les vrais prix par langue tirés des ventes eBay.
  // Tables et règle dans app/ma-collection.js (OWN_LANG_K, ownLangK) : les mêmes servent à la valeur de la collection.
  const langK = ownLangK;
  const pos = v => (v != null && v > 0 ? v : null);

  // Prix de référence. Pokémon : la cote CallIt! (quote() dans app/prix.js), celle de la version reverse ou holo si elle est choisie.
  // Autres jeux : la MOYENNE SUR 30 JOURS (résiste à un prix gonflé sur une journée), sinon tendance, sinon prix bas.
  const QSRC = { moy: 'ventes des 7 et 30 derniers jours', tendance: 'tendance', bas: 'offre la moins chère' };
  function basePrice(c) {
    if (!c.p) return null;
    if (PKM) { const q = (L.reverse && quoteHolo(c)) || quote(c); return q ? { v: q.v, src: QSRC[q.src] + (q.holo ? ', version reverse ou holo' : ''), q } : null; }
    if (L.reverse && pos(pf(c, 'trendHolo'))) return { v: pf(c, 'trendHolo'), src: 'tendance reverse ou holo' };
    const a30 = pos(moy30(c)), tr = pos(pf(c, 'trend')), lo = pos(pf(c, 'low'));
    if (a30) return { v: a30, src: 'moyenne 30 jours' };
    if (tr) return { v: tr, src: 'tendance' };
    if (lo) return { v: lo, src: 'prix bas' };
    return null;
  }
  const FIRST_K = 2.5;
  function estimate(c) {
    if (window.CallItVentes && CallItVentes.sansCote(c, st.first)) return null; // 1re édition du Set de Base : ses ventes, pas un calcul
    let b = basePrice(c); if (!b) return null;
    const lk = langK(c, st.lang);
    // Langue absente de la base (ex. japonais d'une carte Neo) : même règle des langues, affichée comme estimation
    if (lk !== 1 || st.lang) b = { v: b.v * lk, src: b.src, lang: true, raw: b.v, q: b.q };
    // 1re édition : Cardmarket ne sépare pas son prix. Repère prudent (×2,5), affiché comme estimation, avec les ventes eBay pour vérifier.
    if (st.first && (c.f & 2)) b = { v: b.v * FIRST_K, src: b.src, lang: true, first: true, raw: b.raw || b.v, q: b.q };
    if (L.graded) {
      const [k1, k2] = GRADE_K[L.grade] || GRADE_K['9'], g = GRADER_K[L.grader] || 0.6;
      const adj = k => (k > 1 ? 1 + (k - 1) * g : k);
      const lo = b.v * adj(k1), hi = b.v * adj(k2); // b inclut déjà l'écart de langue
      return { lo, hi, mid: Math.sqrt(lo * hi), kind: 'ordre', base: b };
    }
    const k = COND_K[L.cond] || 1;
    return { mid: b.v * k, kind: k === 1 && !b.lang ? 'cote' : 'estim', base: b };
  }
  // Signal de manipulation ou d'emballement : tendance du jour ou moyenne 7 j loin de la moyenne 30 j
  function alertOf(c) {
    if (PKM) { // ventes des 7 derniers jours loin de celles du mois, sinon la raison d'une confiance faible
      const b = basePrice(c), q = b && b.q; if (!q) return '';
      if (q.d >= 0.3 && !q.dup) return F('Ventes 7 j : +{0} % par rapport au mois. Hausse à confirmer.', Math.round(q.d * 100));
      if (q.d <= -0.3 && !q.dup) return F('Ventes 7 j : −{0} % par rapport au mois, la cote suit la baisse.', Math.round(-q.d * 100));
      return q.conf === 0 ? COTE_POURQUOI[coteWhy(q)] || '' : '';
    }
    const a30 = pos(moy30(c)), tr = pos(pf(c, 'trend')), a7 = pos(pf(c, 'avg7'));
    if (!a30) return '';
    const d = Math.max(tr ? tr / a30 - 1 : 0, a7 ? a7 / a30 - 1 : 0), m = Math.min(tr ? tr / a30 - 1 : 0, a7 ? a7 / a30 - 1 : 0);
    if (d >= 0.3) return F('Prudence : le prix a pris {0} % sur la moyenne 30 jours. On garde la moyenne comme repère.', Math.round(d * 100));
    if (m <= -0.3) return F('Le prix a baissé de {0} % par rapport à la moyenne 30 jours.', Math.round(-m * 100));
    return '';
  }

  /* ---------- Petites fonctions ---------- */
  const card = () => (st.key ? BYKEY.get(st.key) : null);
  // Langues proposées pour une carte : celles de la base, plus le japonais pour une carte internationale.
  // Beaucoup de cartes japonaises anciennes (Neo, Base…) ne sont pas dans la base sous leur propre set :
  // on garde alors la carte internationale et la cote suit la langue choisie (règle des langues de app/ma-collection.js).
  // Sets anciens (Jungle, Fossile, Set de Base 2…) : la même carte existe en holo et en non holo, avec deux numéros
  const holoTwin = c => { if (!PKM || !c || !c.set || typeof isVintage !== 'function' || !isVintage(c)) return null; const nm = c.n.en || cardName(c);
    return CARDS.find(x => x !== c && x.set === c.set && (x.n.en || cardName(x)) === nm && ((x.f & 1) !== (c.f & 1))) || null; };
  // Cartes internationales : la base ne connaît parfois que EN/FR/DE (ex. EX Gardiens de Cristal), mais elles sont aussi sorties
  // en italien et en espagnol ; on propose toujours les langues européennes, plus JA (vieilles japonaises absentes de la base)
  const LV_EU = ['en', 'fr', 'de', 'it', 'es'];
  const lvLangs = c => { const l = (c && c.langs) || []; if (!(PKM && c && c.set && c.set.reg === 'en')) return l; const all = [...new Set([...LV_EU, ...l])]; const order = ['en', 'fr', 'de', 'es', 'it', 'pt', 'ja']; return [...all, ...(all.includes('ja') ? [] : ['ja'])].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)); };
  const condName = k => (CONDS.find(x => x[0] === k) || ['', k])[1];
  const parseNum = s => { const v = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  function pick(key, lang) {
    stopFollow(); st.key = key; st.lang = lang || null; st.livePrice = ''; st.results = []; st.picking = null; st.alts = [...new Set([st.key, ...(st.alts || [])])].filter(k => k && k !== key); st.cmp = false; st.first = false; st.altOk = false; st.altOpen = false;
    { vus(); recent = [{ key, lang: st.lang, t: Date.now() }, ...recent.filter(r => r.key !== key)]; vusSave(); }
    if (st.tampImg && st.tampFor !== key) { st.tampFor = key; const im = st.tampImg; setTimeout(() => tamponsLive(im), 0); } // carte choisie après une photo : ses tampons
    const c = BYKEY.get(key); if (c && c.cm) loadHistFor(c);
    draw();
  }
  // « Pas celle-ci ? » : on complète avec les autres versions du même nom, les plus proches en date d'abord
  // (ex. Mewtwo promo Wizards proposé : le Mewtwo du Set de Base et du Set de Base 2 doivent être à un clic)
  function withSameName(key, alts, max) {
    const c = BYKEY.get(key); if (!c) return alts;
    const nm = norm(c.n.en || cardName(c)), d0 = Date.parse(c.set.date || '') || 0, have = new Set([key, ...alts]);
    const more = CARDS.filter(x => !have.has(x.key) && !x.x && norm(x.n.en || cardName(x)) === nm)
      .sort((a, b) => Math.abs((Date.parse(a.set.date || '') || 0) - d0) - Math.abs((Date.parse(b.set.date || '') || 0) - d0));
    return [...alts, ...more.map(x => x.key)].slice(0, Math.max(max, alts.length));
  }
  let fixed = null; // dernière faute corrigée par find()
  function find(q) {
    const keep = S.sort; S.sort = 'pert';
    let r = searchCards(new URLSearchParams({ q })) || [];
    // Faute de frappe (« dracofeu ») : on montre tout de suite les cartes du nom corrigé
    fixed = null; if (!r.length && typeof fuzzySearch === 'function') { const fx = fuzzySearch(new URLSearchParams({ q }), r); if (fx) { r = fx.res; fixed = fx; } }
    S.sort = keep;
    return r.slice(0, 80);
  }

  /* ---------- Historique (même source que la fiche carte : relevé quotidien de la cote) ---------- */
  const HL = new Map();
  // Changement de jeu sans recharger la page : la carte choisie et les résultats étaient ceux de l'ancien jeu
  window.addEventListener('callit:jeu', () => { Object.assign(st, { key: null, lang: null, q: '', results: [], alts: [], picking: null }); });
  async function loadHistFor(c) {
    const n = histCle(c.cm, c);
    if (!HIST.has(n)) { try { const r = await fetch('historique/' + n + '.json', { cache: 'no-cache' }); if (r.ok) HIST.set(n, await r.json()); } catch (e) {} }
    const h = HIST.get(n); if (!h) return;
    HL.set(c.key, histPts(h, c.cm));
    if (st.key === c.key) draw();
  }
  function curvePts(c) {
    const s = histPer(c, HL.get(c.key), st.hp || 30); // même courbe que la fiche carte : nos relevés
    if (s) return { pts: s.pts, pc: s.pc, days: s.days, av: s.av, label: s.rep ? F('Moyennes {0}, puis {1} jour relevé', 'Cardmarket', s.rel) : F('{0} derniers jours relevés par CallIt!', s.rel) };
    const now = Date.now();
    const pts = [[30, 'moy. 30 j', moy30(c)], [7, 'moy. 7 j', pf(c, 'avg7')], [1, 'hier', pf(c, 'avg1')], [0, 'auj.', pf(c, 'trend')]]
      .filter(x => x[2] > (x[0] ? 0 : COTE.ARTEFACT)).map(x => [new Date(now - x[0] * 864e5), x[2], x[1]]); // 0,02 : tendance que Cardmarket affiche quand il n'en calcule pas
    return { pts, label: F('Moyennes {0} sur 30 jours', 'Cardmarket') };
  }

  /* ---------- Vue ---------- */
  const B = (on, lv, v, label, extra = '') => `<button type="button" class="chip${on ? ' on' : ''}" data-lv="${lv}" data-v="${esc(v)}" aria-pressed="${!!on}" ${extra}>${label}</button>`;
  const canScreen = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad/i.test(navigator.userAgent);
  const canPip = () => 'documentPictureInPicture' in window && !pipWin;

  function shell() {
    return `<div class="live${L.compact ? ' compact' : ''}" id="live-root">
      <div class="lv-top"><button type="button" class="iconbtn" data-lv="close" aria-label="Quitter le mode Live">${icon('back')}</button>
        <b class="lv-title"><span class="lv-dot"></span>Live</b>
        <div class="row" style="gap:6px"><button type="button" class="iconbtn lv-helpbtn" data-lv="help" aria-label="Comment ça marche" title="Comment ça marche">?</button><button type="button" class="iconbtn" data-lv="custom" aria-label="Choisir les blocs affichés" title="Personnaliser">${icon('set')}</button></div></div>
      ${PKM ? `<div class="face lv-kind" role="group" aria-label="Type de produit">${[['cartes', 'Cartes'], ['scelles', 'Scellés']].map(([k, l]) => `<button type="button" data-lv="kind" data-v="${k}" aria-pressed="${sealedMode() === (k === 'scelles')}">${l}</button>`).join('')}</div>` : ''}
      <div id="lv-help"></div>
      <form class="lv-search" data-lv-form="1" autocomplete="off"><input id="lvq" type="search" enterkeyhint="search" placeholder="${sealedMode() ? 'Set et produit (ex. 151 display, ETB Évolutions Prismatiques)' : esc(F('Nom ou numéro (ex. {0})', carteExemple()))}" aria-label="Chercher ce qui est montré dans le live" value="${esc(st.q)}"></form>
      <div class="lv-scan" id="lv-scan"></div>
      <div id="lv-body"></div>
    </div>`;
  }
  /* ---------- Aide « Comment ça marche » : 3 étapes, ouverte la 1re fois, repliable, rouvrable avec « ? » ----------
     Le texte suit l'appareil : ordinateur (on connecte l'onglet du live) ou téléphone (photo, capture d'écran). */
  const helpOpen = () => !st.custom && (st.help != null ? st.help : (!L.helpSeen && !L.compact));
  function helpHtml() {
    if (!helpOpen()) return '';
    const step = (n, title, inner) => `<li><span class="lv-hn">${n}</span><div><b>${title}</b>${inner}</div></li>`;
    let steps, foot = '';
    if (canScreen()) {
      const go = canPip() ? 'Démarrer' : 'Connecter le live';
      steps = step(1, 'Ouvre le live eBay dans un autre onglet', '')
        + step(2, 'Connecte l’onglet du live', `<p>${esc(F('Clique sur « {0} », puis choisis l’onglet du live dans la fenêtre de Chrome.', tr(go)))}</p>
          <div class="lv-hwhy"><span>CallIt! ne voit que cet onglet, et seulement quand tu cliques.</span></div>`)
        + step(3, esc(F('Quand la carte est montrée, clique sur « {0} »', tr('Scanner'))), '<p>Ou appuie sur Espace.</p>');
    } else {
      const android = /Android/i.test(navigator.userAgent), bulle = typeof window.CallItBulleBouton === 'function' && window.CallItBulleBouton();
      const cas = [['Live sur un autre écran :', 'touche Photo et vise l’écran.'],
        bulle ? ['Live sur ce téléphone :', 'touche « Bulle par-dessus eBay », la cote reste au-dessus du live.']
          : android ? ['Live sur ce téléphone :', 'fais une capture d’écran, touche Partager et choisis CallIt!']
          : ['Live sur ce téléphone :', 'fais une capture d’écran, reviens ici et touche « Capture d\'écran ».'],
        ['Ou', 'tape son nom ou son numéro (4/102).']];
      steps = step(1, 'Ouvre le live', '<p>Sur ce téléphone ou sur un autre écran.</p>')
        + step(2, 'Montre la carte à CallIt!', `<div class="lv-hcas">${cas.map(([a, b]) => `<div><b>${a}</b> <span>${b}</span></div>`).join('')}</div>`)
        + step(3, 'Lis la cote', '<p>Tape le prix de l’enchère pour savoir si c’est une bonne affaire.</p>');
      foot = '<small>Rien n’est lu tant que tu ne touches pas Photo.</small>';
    }
    return `<section class="lv-help" aria-label="Comment ça marche"><div class="lv-hhead"><h2>Comment ça marche</h2><button type="button" class="lv-hfold" data-lv="helpok" aria-expanded="true">Masquer <span aria-hidden="true">⌃</span></button></div>
      <ol class="lv-hsteps">${steps}</ol><div class="lv-hfoot">${foot}<button type="button" class="btn small" data-lv="helpok">J’ai compris</button></div></section>`;
  }
  const helpRow = () => `<button type="button" class="lv-hrow" data-lv="help" aria-expanded="false"><span class="lv-hq" aria-hidden="true">?</span><span>Comment ça marche</span><span class="lv-hchev" aria-hidden="true">⌄</span></button>`;

  function scanBar() {
    relayCheck();
    const s = st.scan;
    // Petite illustration : l'écran du live avec la fenêtre CallIt! par-dessus, dans le coin
    const PIP_ART = `<svg class="lv-pipart" viewBox="0 0 96 64" aria-hidden="true"><rect x="1" y="1" width="94" height="62" rx="8" class="scr"/><circle cx="30" cy="26" r="9" class="ppl"/><path d="M14 56c2-10 9-15 16-15s14 5 16 15" class="ppl"/><rect x="42" y="16" width="14" height="19" rx="2" class="crd"/><circle cx="10" cy="9" r="2.5" class="rec"/><rect x="58" y="30" width="33" height="28" rx="5" class="win"/><rect x="62" y="35" width="9" height="12" rx="1.5" class="crd"/><rect x="74" y="36" width="13" height="4" rx="2" class="txt"/><rect x="74" y="43" width="9" height="4" rx="2" class="eur"/></svg>`;
    const pipCall = canPip() ? `<div class="lv-pipcall">${PIP_ART}<div class="lv-piptxt"><b>Fenêtre flottante</b><span>Active-la pour garder la cote sous les yeux pendant le live, par-dessus eBay.</span></div><button type="button" class="btn small" data-lv="pip">Activer</button></div>` : '';
    const files = `<input type="file" accept="image/*" capture="environment" id="lvcam" hidden><input type="file" accept="image/*" id="lvshot" hidden>`;
    const bulle = typeof window.CallItBulleBouton === 'function' ? window.CallItBulleBouton() : '';
    let btns;
    // Un seul clic pour tout lancer : fenêtre flottante, puis choix de l'onglet du live (Chrome demande toujours ce choix)
    if (canScreen() && !scr && canPip()) btns = `<div class="lv-pipcall lv-start">${PIP_ART}<div class="lv-piptxt"><b>Démarrer le live</b><span>La cote s’ouvre dans une fenêtre flottante, par-dessus eBay. Choisis ensuite l’onglet du live.</span></div><button type="button" class="btn small primary" data-lv="start">Démarrer</button></div>
        <div class="small lv-pipinfo">Rien n’est lu tant que tu ne cliques pas sur « Scanner ». <button type="button" class="linkbtn" data-lv="share">Sans fenêtre flottante</button></div>${files}`;
    else if (canScreen() && !scr) btns = `<div class="lv-setup">
        <div><b>Connecte l’onglet du live</b><div class="small lv-pipinfo">Rien n’est lu tant que tu ne cliques pas sur « Scanner ».</div></div>
        <div class="lv-btns"><button type="button" class="btn small primary" data-lv="share">${icon('camera', 16)} Connecter le live</button></div>
        ${files}</div>`;
    else if (canScreen() && iaMain()) btns = `${pipCall}<div class="lv-btns">
        <button type="button" class="btn small primary" data-lv="ia" title="Raccourci : touche Espace">${icon('camera', 16)} Scanner</button>${sealedMode() ? '' : `<button type="button" class="btn small" data-lv="ialot">${bi(st.lot, 'Lot', 'Ajouter au lot')}</button>`}${st.key && !sealedMode() && !st.lot ? `<button type="button" class="btn small" data-lv="iapg">${esc(tr(pgLabel()))}</button>` : ''}
        <button type="button" class="btn small lv-gear${st.iaSet ? ' on' : ''}" data-lv="iaset" aria-expanded="${!!st.iaSet}" title="${esc(tr('Réglages'))}" aria-label="${esc(tr('Réglages'))}">⚙</button><button type="button" class="linkbtn" data-lv="stop">Déconnecter</button></div>`;
    else if (canScreen()) btns = `${pipCall}<div class="lv-btns">
        <button type="button" class="btn small primary" data-lv="grab" title="Raccourci : touche Espace">${icon('camera', 16)} Scanner</button>
        <button type="button" class="btn small" data-lv="zone">${bi(L.zone, 'Choisir la zone', 'Zone')}</button><button type="button" class="linkbtn" data-lv="stop">Déconnecter</button></div>`;
    else btns = `<div class="lv-btns">${bulle}<label class="btn small primary" for="lvcam" role="button">${icon('camera', 16)} Scanner</label><input type="file" accept="image/*" capture="environment" id="lvcam" hidden>
        <label class="btn small" for="lvshot" role="button">Capture d'écran</label><input type="file" accept="image/*" id="lvshot" hidden></div>`;
    let msg = '';
    if (s && s.status === 'lecture') msg = `<div class="small">${s.first ? 'Lecture de la carte… (quelques secondes la première fois)' : 'Lecture de la carte…'}</div>`;
    else if (s && s.status === 'erreur') msg = `<div class="small">${esc(s.text)}</div>`;
    else if (s && s.status === 'scelles') msg = `<div class="small">${st.sid ? 'Produit reconnu.' : 'Touche le bon produit ci-dessous.'}</div>`;
    else if (s && s.status === 'compare') msg = `<div class="small"><b>${esc(s.name)}</b> reconnu : comparaison avec les différentes versions…</div>`;
    else if (s && s.status === 'versions') msg = `<div class="small"><b>${esc(s.name)}</b> reconnu, mais pas son numéro : touche la bonne version ci-dessous (les plus chères d’abord), ou ajoute le numéro dans la recherche.</div>`;
    else if (s && s.status === 'rien' && sealedMode()) msg = `<div class="small">Aucun produit reconnu : les logos de set sont difficiles à lire. Tape le set et le type de produit juste au-dessus.</div>`;
    else if (s && s.status === 'rien') msg = `<div class="small">${scr ? 'Aucune carte reconnue. Tape le nom juste au-dessus (le curseur y est déjà), ou resserre la zone autour de la carte.' : 'Aucune carte reconnue. Tape le nom juste au-dessus (le curseur y est déjà), ou reprends la photo avec le numéro bien lisible.'}</div>`;
    else if (scr && !L.zone && !iaMain()) msg = `<div class="small">Astuce : choisis la zone une fois, autour de l’endroit où le vendeur montre la carte. Ensuite, un clic ou la touche Espace suffit.</div>`;

    // Lectures IA offertes : plus rien ce mois-ci, ou pas encore connecté (30 lectures par mois avec un compte)
    if (!msg && relayOut()) {
      let quand = ''; try { quand = relay.renouvelle ? new Date(relay.renouvelle + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) : ''; } catch (e) {}
      // CallIt! Pro (pro.js, abonnement Stripe) : proposé seulement une fois les paiements ouverts
      const proOk = typeof pro === 'object' && pro && typeof pro.actif === 'function' && pro.actif();
      msg = `<div class="small lv-iainfo">${esc(relay.offre === 'gratuit' && quand ? F('Lectures du mois utilisées. Elles reviennent le {0}.', quand) : tr('Lectures offertes toutes utilisées.'))}</div>`
        + (proOk ? `<div class="lv-pro"><span><b>${esc(tr('CallIt! Pro'))}</b> <span>${esc(tr('Lectures sans limite pendant tes lives.'))}</span></span><button type="button" class="btn small primary" data-lv="pro">${esc(F('Passer à Pro · {0}', '5 € / ' + tr('mois')))}</button></div>` : '');
    } else if (!msg && !iaKey() && !relay && !(typeof me === 'object' && me) && typeof acctReady === 'function' && acctReady() && !sealedMode() && !st.key && !st.lot)
      msg = `<div class="small lv-iainfo"><a href="#/reglages?compte=connecter">${esc(tr('Connecte-toi'))}</a> <span>${esc(tr('pour mieux lire les cartes : 30 lectures offertes chaque mois.'))}</span></div>`;
    if (s && s.status === 'lot') msg = `<div class="small">Lot lu : vérifie chaque carte ci-dessous.</div>`;
    else if (s && s.via === 'ia' && s.status === 'fini') msg = `<div class="small"><span>${s.unsure && !st.altOk ? 'Carte trouvée, version à vérifier (« Pas celle-ci ? »).' : 'Carte trouvée.'}</span> ${msg.replace(/^<div class="small">|<\/div>$/g, '')}</div>`;
    if (s && s.status === 'ia') msg = `<div class="small">Lecture de la carte…</div>`;
    return btns + msg + iaRow() + pgHtml() + (st.picking ? zonePicker() : '') + (s && s.preview && !st.picking && !st.altOk ? `<img class="lv-prev" src="${s.preview}" alt="Zone lue">` : '');
  }
  function body() {
    if (st.custom) return customPanel();
    if (sealedMode()) return sealedBody();
    const q = st.q.trim();
    let out = '';
    if (st.lot) return (q.length >= 2 ? `<div class="lv-list">${find(q).slice(0, 8).map(c => `<button type="button" class="line lv-res" data-lv="pick" data-v="${esc(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>+ ${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span></span><span class="px"><b class="num">${basePrice(c) ? eurC(basePrice(c).v) : '—'}</b></span></button>`).join('')}</div>` : '') + lotBody();
    let list = st.results.length ? st.results : (q.length >= 2 && !st.key ? find(q) : []);
    // Beaucoup de résultats (ex. « eevee promo ») : on peut filtrer par série et en voir plus que 8
    let setBar = '', more = '';
    // « Promos seulement » (comme dans la bulle, PR #371) : un numéro comme 22 existe dans des dizaines de sets ; les promos d'un live passent devant
    const estPromo = c => !!(c && c.set && (/promo|black star/i.test((c.set.name && (c.set.name.en || c.set.name.fr)) || '') || /-p$|^p-|promo/i.test(c.set.id || '') || c.pr));
    const nPromo = list.filter(estPromo).length, chipP = nPromo && (nPromo < list.length || st.fpromo) ? `<button type="button" class="lv-fp${st.fpromo ? ' on' : ''}" data-lv="fpromo" aria-pressed="${!!st.fpromo}">${esc(F('Promos seulement ({0})', nPromo))}</button>` : '';
    if (st.fpromo && nPromo) list = list.filter(estPromo); else if (!nPromo) st.fpromo = false;
    if (list.length > 8 || st.fyear || st.fset || chipP) {
      // Année d'abord (ex. 1999), puis la série (collection) parmi les cartes de cette année
      const years = [...new Set(list.map(x => x.set && year(x.set)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
      if (st.fyear && !years.includes(st.fyear)) st.fyear = null;
      const selY = years.length > 1 ? `<label class="lv-fsel lv-fy"><select data-lvf="fyear" aria-label="${esc(tr('Année'))}"><option value="">${esc(tr('Année'))}</option>${years.map(y => `<option value="${y}"${st.fyear === y ? ' selected' : ''}>${y}</option>`).join('')}</select></label>` : '';
      if (st.fyear) list = list.filter(x => x.set && year(x.set) === st.fyear);
      const sk = x => setName(x.set) + '|' + year(x.set), sets = new Map(); list.forEach(x => { if (x.set && !sets.has(sk(x))) sets.set(sk(x), x.set); });
      if (st.fset && !sets.has(st.fset)) st.fset = null;
      const selS = sets.size > 1 ? `<label class="lv-fsel lv-fs"><select data-lvf="fset" aria-label="${esc(tr('Set'))}"><option value="">${esc(tr('Set'))}</option>${[...sets.entries()].sort((a, b) => (b[1].date || '').localeCompare(a[1].date || '')).map(([k, x]) => `<option value="${esc(k)}"${st.fset === k ? ' selected' : ''}>${esc(setName(x))}${year(x) && !st.fyear ? ' · ' + year(x) : ''}</option>`).join('')}</select></label>` : '';
      if (selY || selS || chipP) setBar = `<div class="lv-filters">${chipP}${selY}${selS}</div>`;
      if (st.fset) list = list.filter(x => x.set && sk(x) === st.fset);
      const lim = st.flim || 8;
      if (list.length > lim) more = `<button type="button" class="btn small lv-more" data-lv="fmore">${voirPlus(list.length - lim, list.length, n => esc(F('Voir plus ({0})', n)))}</button>`;
      list = list.slice(0, lim);
    }
    if (list.length && fixed && !st.results.length) out += `<div class="small">${esc(fixed.drop ? F('Aucune carte avec tous ces mots. Résultats sans « {0} » :', fixed.drop) : F('Tu voulais dire « {0} » ?', fixed.q))}</div>`;
    if (list.length) out += `${setBar}<div class="lv-list">${list.map(c => `<button type="button" class="line lv-res" data-lv="pick" data-v="${esc(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}${year(c.set) ? ' · ' + year(c.set) : ''}</span></span><span class="px"><b class="num">${basePrice(c) ? eurC(basePrice(c).v) : '—'}</b></span></button>`).join('')}</div>${more}`;
    else if (q.length >= 2 && !st.key) out += `<div class="note">${esc(F('Aucune carte trouvée pour « {0} ».', q))}</div>`;
    const c = card();
    if (c && !list.length && st.alts && st.alts.length && st.cmp) out += cmpHtml(c);
    else if (c && !list.length && st.alts && st.alts.length && !(st.altOpen || (st.scan && st.scan.unsure && !st.altOk))) out += `<div class="lv-alts"><button type="button" class="chip" data-lv="altopen" aria-expanded="false">${esc(tr('Pas celle-ci ?'))}</button></div>`;
    else if (c && !list.length && st.alts && st.alts.length) out += `<div class="lv-alts">${st.altOk || st.altOpen ? `<span class="small">Pas celle-ci ?</span>` : `<button type="button" class="chip lv-altok" data-lv="altok">✓ ${esc(tr('C’est elle'))}</button><span class="small">${esc(tr('ou'))}</span>`}${st.shot ? `<button type="button" class="chip lv-cmpbtn" data-lv="cmp">${esc(tr('Agrandir et comparer'))}</button>` : ''}${st.alts.map(k => { const x = BYKEY.get(k); return x ? `<button type="button" class="chip" data-lv="pick" data-v="${esc(k)}">${esc(cardName(x))} · ${esc(setName(x.set))} ${esc(numCode(x))}</button>` : ''; }).join('')}<button type="button" class="chip lv-cmpbtn" data-lv="allver" data-v="${esc(cardName(c))}">${esc(F('Toutes les versions de {0}', cardName(c)))}</button></div>`;
    if (c && !list.length) out += v10Html(c) + L.blocks.filter(b => b[1] && !['carte', 'prix', 'live'].includes(b[0])).map(([id]) => blockHtml(id, c)).join('');
    if (!c && !list.length && !q) out += vus().length ? `<div class="small" style="margin:10px 2px 6px;font-weight:600">${esc(tr('Vues récemment'))}</div><div class="chips lv-recent">${[...recent.filter(r => wished(r.key)), ...recent.filter(r => !wished(r.key))].map(r => { const x = BYKEY.get(r.key), w = wished(r.key); return x ? `<button type="button" class="chip${w ? ' lv-envie' : ''}" data-lv="pick" data-v="${esc(r.key)}">${w ? `<span class="lv-coeur on" aria-label="${esc(tr('Dans mes envies'))}">${icon('heart', 13)}</span>` : ''}${esc(cardName(x))} · ${esc(numLabel(x))}</button>` : ''; }).join('')}</div>`
      : '';
    if (!c && !list.length && !q && !helpOpen()) out += helpRow();
    if (!c && !list.length && !q) out += ebayLives();
    return out;
  }
  /* ---------- Les lives eBay de tous les pays ----------
     Chaque site eBay (fr, it, de…) a ses propres lives, mais on peut regarder et acheter dans tous.
     On propose donc tous les pays, celui de l'utilisateur en premier. Simples liens : rien n'est lu automatiquement. */
  // Adresse eBay Live = /ebaylive (l'ancienne /live mène à une page d'erreur). channel = l'onglet cartes à collectionner
  // de chaque pays, relevé à la main sur chaque site le 27/11/2026. L'Espagne n'a pas encore de lives (page vide) : pas de drapeau.
  const EBAY_LIVE = [['fr', 'France', 'ef7Ct1y6taUnsQob'], ['it', 'Italie', 'mqX9F79xECIQh4Az'], ['de', 'Allemagne', '2X81SE4FeRpiR1O9'], ['co.uk', 'Royaume-Uni', 'FWmfQGrdorhkCRcS'],
    ['com', 'États-Unis', 'oHjQFTlZ5cYgWkjB'], ['ca', 'Canada', 'OnuoXpnZ6eE9iSat'], ['com.au', 'Australie', 'NqET4XA8BzIgOIAR']];
  /* Petits drapeaux dessinés (les drapeaux emoji ne s'affichent pas sous Windows) */
  const FL = b => `<svg class="lv-flag" viewBox="0 0 30 20" aria-hidden="true">${b}</svg>`;
  const UKJ = '<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6"/><path d="M15 0V20M0 10H30" stroke="#C8102E" stroke-width="3.4"/>';
  const FLAG = {
    fr: FL('<rect width="10" height="20" fill="#002654"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE1126"/>'),
    it: FL('<rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE2B37"/>'),
    de: FL('<rect width="30" height="7" fill="#000"/><rect y="6.6" width="30" height="6.8" fill="#DD0000"/><rect y="13.3" width="30" height="6.7" fill="#FFCE00"/>'),
    es: FL('<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>'),
    'co.uk': FL(UKJ),
    com: FL('<rect width="30" height="20" fill="#fff"/>' + [0, 2, 4, 6, 8, 10, 12].map(i => `<rect y="${i * 20 / 13}" width="30" height="${20 / 13}" fill="#B22234"/>`).join('') + '<rect width="13" height="10.8" fill="#3C3B6E"/>'),
    ca: FL('<rect width="30" height="20" fill="#fff"/><rect width="7.5" height="20" fill="#D52B1E"/><rect x="22.5" width="7.5" height="20" fill="#D52B1E"/><path d="M15 4l1.2 2.4 1.8-.6-.6 3.4 2-1.6.6 1.4 1.8-.2-1 2.2 1 .6-4 3h-1.6v2.4h-.4V15H13.2l-4-3 1-.6-1-2.2 1.8.2.6-1.4 2 1.6-.6-3.4 1.8.6z" fill="#D52B1E"/>'),
    'com.au': FL('<rect width="30" height="20" fill="#012169"/><svg width="15" height="10" viewBox="0 0 30 20">' + UKJ + '</svg><g fill="#fff"><circle cx="7.5" cy="15" r="2"/><circle cx="23" cy="4" r="1"/><circle cx="20" cy="10" r="1"/><circle cx="26" cy="9" r="1"/><circle cx="23" cy="16.5" r="1.1"/></g>'),
  };
  FLAG.en = FLAG['co.uk']; FLAG.ja = FL('<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#BC002D"/>');
  FLAG.pt = FL('<rect width="30" height="20" fill="#DA291C"/><rect width="12" height="20" fill="#046A38"/><circle cx="12" cy="10" r="3.6" fill="#FFE900"/>');
  // Offres Cardmarket de la carte, déjà filtrées (langue, état choisi ou mieux, 1re édition, reverse) : simples liens, rien n'est lu
  // Tampon « Edition 1 » dessiné (cercle noir, « EDITION » en arc, gros 1), comme sur les cartes de 1999-2000
  const ED1 = ED1_LOGO; // app/analyse.js : le même logo au Scanner
  // Sans tampon (édition illimitée) : le même rond, vide, en pointillés
  const ED0 = `<svg class="lv-ed1 lv-ed0" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3.2" opacity=".75"/></svg>`;
  function cmLinks(c) {
    if (!c || !c.cm || typeof cmProductUrl !== 'function' || L.graded) return '';
    const lg = st.lang && CM_LANG[st.lang] ? st.lang : null;
    const url = cmProductUrl(c, lg ? [lg] : [], L.cond) + (st.first && (c.f & 2) ? '&isFirstEd=Y' : '') + (L.reverse ? '&isReverseHolo=Y' : '');
    const what = [lg ? (LANG[lg] || { short: lg }).short : tr('Toutes langues'), F('{0} ou mieux', L.cond), L.reverse ? 'Reverse' : ''].filter(Boolean).join(' · ');
    return `<a class="btn small lv-cmbtn" href="${esc(url)}" target="_blank" rel="noopener" title="${esc(tr('Choisis la langue et l’état au-dessus : la page Cardmarket s’ouvre déjà filtrée, la première offre est le premier prix. Lien externe, sans commission.'))}">${lg ? FLAG[lg] || '' : ''}${esc(tr('Offres Cardmarket'))}<span class="lv-cmwhat">${esc(what)}</span>${st.first && (c.f & 2) ? ED1 : ''}</a>`;
  }
  function ebayLives() {
    const mine = (COUNTRY[S.country] || COUNTRY.FR).ebay;
    const list = EBAY_LIVE.slice().sort((a, b) => (b[0] === mine) - (a[0] === mine));
    const chan = d => (EBAY_LIVE.find(x => x[0] === d) || [])[2];
    const link = d => { const u = `https://www.ebay.${d}/ebaylive` + (chan(d) ? '?channel=' + chan(d) : ''); return window.callitPartnerLink ? window.callitPartnerLink(u) : { url: u, partner: false }; };
    const anyPartner = list.some(([d]) => link(d).partner);
    return `<div class="lv-ebaylive"><div class="small" style="margin:0 2px 6px;font-weight:600">Lives eBay de tous les pays</div>
      <div class="chips">${list.map(([d, n]) => `<a class="chip lv-flagchip${d === mine ? ' on' : ''}" href="${esc(link(d).url)}" target="_blank" rel="noopener" title="eBay.${esc(d)} · ${esc(tr(n))}" aria-label="Lives eBay ${esc(tr(n))}">${FLAG[d] || ''}eBay</a>`).join('')}</div>
      <div class="small" style="margin-top:6px"><span>${anyPartner ? 'Liens partenaires : CallIt! touche une petite commission d’eBay si tu achètes, sans frais pour toi.' : 'Liens externes, sans commission.'}</span>${anyPartner ? ' <span>Ça nous aide à garder un maximum de fonctionnalités gratuites.</span>' : ''}</div></div>`;
  }
  // Ce que l'IA a vu sur la carte et qui change la cote : version reverse choisie pour toi, tampon (prerelease, staff…)
  function iaVarNote(c) {
    const v = st.iaVar; if (!v || v.key !== c.key) return '';
    const t = [v.rev ? tr('Version reverse choisie d’après l’image : change-la plus bas si besoin.') : '', v.tampon ? F('Tampon vu sur la carte : {0}. La cote affichée est celle de la carte sans tampon : vérifie les ventes de cette version.', v.tampon) : ''].filter(Boolean);
    return t.length ? `<div class="small lv-iavar">${t.map(esc).join('<br>')}</div>` : '';
  }
  // Choix détaillés de la carte (version, brute ou gradée, état, langue, édition) : bloc Prix et « Plus de choix »
  function condChipsHtml(c) {
    const hasRev = PKM ? quoteHolo(c) : pos(pf(c, 'trendHolo'));
    const twin = holoTwin(c);
    return `${twin ? `<div class="chips lv-chips"><span class="small lv-lab">Version</span>${B(!!(c.f & 1), 'twin', c.f & 1 ? '' : twin.key, esc(tr('Holo')) + ' · ' + esc(numLabel(c.f & 1 ? c : twin)))}${B(!(c.f & 1), 'twin', c.f & 1 ? twin.key : '', esc(tr('Non holo')) + ' · ' + esc(numLabel(c.f & 1 ? twin : c)))}</div>` : ''}${hasRev ? `<div class="chips lv-chips"><span class="small lv-lab">Version</span>${B(!L.reverse, 'norm', '', 'Normale')}${B(L.reverse, 'rev', '', 'Reverse / holo')}</div>` : ''}
        <div class="chips lv-chips"><span class="small lv-lab">Carte</span>${B(!L.graded, 'raw', '', 'Brute')}${B(L.graded, 'gradee', '', 'Gradée')}</div>
        ${L.graded ? `<div class="chips lv-chips">${GRADERS.filter(g => g !== 'Autre').map(g => B(L.grader === g, 'grader', g, esc(g))).join('')}</div><div class="chips lv-chips">${GRADES.map(g => B(L.grade === g, 'grade', g, g === '6' ? '6 et moins' : g.replace('.', ','))).join('')}</div>`
        : `<div class="chips lv-chips">${CONDS.map(([k, n]) => B(L.cond === k, 'cond', k, condDot(k) + k, `title="${esc(n)}"`)).join('')}</div>`}
        ${lvLangs(c).length > 1 ? `<div class="chips lv-chips lv-langs"><span class="small lv-lab">Langue</span>${B(!st.lang, 'lang', '', 'Toutes')}${lvLangs(c).map(l => B(st.lang === l, 'lang', l, FLAG[l] || esc((LANG[l] || { short: l }).short), `title="${esc((LANG[l] || { name: l }).name)}" aria-label="${esc((LANG[l] || { name: l }).name)}"`).replace('class="chip', 'class="chip lv-flagchip')).join('')}</div>` : ''}
        ${c.f & 2 ? `<div class="chips lv-chips"><span class="small lv-lab">${esc(tr('Édition'))}</span>${B(!st.first, 'first', '', ED0, `title="${esc(tr('Illimitée (sans tampon)'))}" aria-label="${esc(tr('Illimitée (sans tampon)'))}"`).replace('class="chip', 'class="chip lv-ed1chip')}${B(!!st.first, 'first', '1', ED1, `title="${esc(tr('1re édition'))}" aria-label="${esc(tr('1re édition'))}"`).replace('class="chip', 'class="chip lv-ed1chip')}</div>` : ''}`;
  }
  function blockHtml(id, c) {
    const e = estimate(c);
    if (id === 'carte') return `<div class="lv-card"><div class="lv-img">${cimg(c, { lang: st.lang || undefined })}</div><div style="min-width:0;flex:1"><b class="lv-name">${esc(cardName(c, st.lang || undefined))}</b><div class="small">${esc(setName(c.set))} · ${esc(numCode(c))}${year(c.set) ? ' · ' + year(c.set) : ''}${rarFr(c) ? ' · ' + rarH(c) : ''}</div>${iaVarNote(c)}${st.scanRead && typeof scanCheck === 'function' ? scanCheck(st.scanRead.text, st.scanRead.nums, c) : ''}${typeof errBrief === 'function' ? errBrief(c) : ''}
      <div class="row" style="gap:10px;margin-top:6px;flex-wrap:wrap"><button type="button" class="linkbtn" data-lv="fiche">Fiche complète</button><button type="button" class="linkbtn" data-lv="wish">${bi(wished(c.key), '+ Mes envies', 'Dans mes envies ✓')}</button><button type="button" class="linkbtn" data-lv="clear">Autre carte</button></div></div></div>`;
    if (id === 'prix') {
      // Deux choix indépendants : la VERSION (normale ou reverse/holo, si elle existe) et la CONSERVATION (brute ou gradée)
      const condChips = condChipsHtml(c);
      if (!e) return `<div class="lv-block">${condChips}<div class="note" style="margin-top:8px">${esc(c.cml ? F('Pas encore de cote {0} pour cette carte (la version la moins chère de cette carte est à {1}).', SRC(), eur(c.cml)) : F('Pas encore de cote {0} pour cette carte.', SRC()))}</div></div>`;
      const what = [L.cond !== 'NM' && L.cond !== 'MT' ? F('état {0}', tr(condName(L.cond))) : '', st.lang ? (LANG_OF[st.lang] ? tr('version ' + LANG_OF[st.lang]) : F('version {0}', st.lang)) : '', st.first && (c.f & 2) ? tr('1re édition') : ''].filter(Boolean).join(', ');
      const q = e.base.q, m = q ? q.m : null; // Pokémon : la cote, ses mesures (bas, tendance, hier, 7 j, 30 j), sa fourchette et sa confiance
      const k = q && e.kind !== 'ordre' && q.src === 'moy' && q.v >= 1 ? e.mid / q.v : 0; // la fourchette suit l'état et la langue choisis
      const conf = k ? `<div class="small" style="margin-top:3px">${confDot(q)}${F(['Confiance faible · de {0} à {1}', 'Confiance moyenne · de {0} à {1}', 'Confiance bonne · de {0} à {1}'][q.conf], eurR(q.lo * k), eurR(q.hi * k))}</div>` : '';
      // Holo ancienne à la cote peu sûre, en très bon état : la moyenne mélange tous les états, un bel exemplaire part bien plus haut
      const firstNote = (st.first && (c.f & 2) ? `<div class="small lv-bel">${st.ed1Vu === c.key ? esc(tr('Tampon « Edition 1 » repéré sur ta carte : vérifie qu’il est bien là.')) + ' ' : ''}${esc(tr('1re édition : souvent 2 à 5 fois la cote illimitée selon la carte et l’état. Repère prudent, vérifie les ventes eBay.'))}</div>` : '') + (st.tpVu === c.key ? `<div class="small lv-bel">${esc(tr('Tampon anniversaire repéré sur ta carte (Pikachu 25 ou 30 ans) : c’est la réimpression.'))}</div>` : '');
      const bel = !firstNote && q && q.conf === 0 && !L.graded && (L.cond === 'NM' || L.cond === 'MT') && typeof isVintage === 'function' && isVintage(c) && (c.f & 1) && e.mid >= 3
        ? `<div class="small lv-bel">${esc(F('Bel exemplaire : souvent {0} à {1}. Indication : la moyenne mélange tous les états, et les très beaux exemplaires anciens sont rares.', eurR(e.mid * 2), eurR(e.mid * 3)))}</div>` : '';
      const tag = esc(e.kind === 'cote' ? (q ? F(q.holo ? 'Cote {0}, version reverse ou holo, toutes langues' : 'Cote {0}, toutes langues', SRC()) : F('Cote {0}, {1}, toutes langues', SRC(), tr(e.base.src))) : e.kind === 'estim' ? (what ? F('Estimation · {0}', what) : tr('Estimation')) : F('Estimation {0}', tr(L.grader) + ' ' + L.grade.replace('.', ',')));
      const big = e.kind === "ordre" ? `<span class="lv-range">${eurR(e.lo)} – ${eurR(e.hi)}</span>` : eurC(e.mid);
      const al = alertOf(c);
      const ebayL = CallItVentes.lien(c, ventesOpt(c));
      const allLang = e.kind === 'cote' ? '' : e.kind === 'ordre' ? (e.base.v < 10 ? tr('Carte à petit prix : gradée, elle vaut surtout le prix de la gradation.') : '') : F('Toutes langues : {0}', eur(e.base.lang ? e.base.raw : e.base.v));
      return `<div class="lv-block">
        <div class="lv-price lv-pricetop"><div class="lv-big num">${big}</div>${e.kind === 'ordre' ? `<div class="small">${tag}</div>` : ''}${conf}${bel}${firstNote}</div>
        <div class="lv-mini"><span>Moy. 30 j <b class="num">${eur(pos(m ? m[4] : moy30(c)))}</b></span><span>Moy. 7 j <b class="num">${eur(pos(m ? m[3] : pf(c, 'avg7')))}</b></span><span>${m ? 'Hier' : 'Auj.'} <b class="num">${eur(pos(m ? m[2] : pf(c, 'trend')))}</b></span><span>Prix bas <b class="num">${eur(pos(m ? m[0] : pf(c, 'low')))}</b></span></div>
        ${al ? `<div class="lv-alert">${esc(al)}</div>` : ''}
        <div class="lv-opts">${condChips}</div>
        <div class="lv-links"><span class="small">${allLang ? esc(allLang) + ' · ' : ''}<a href="${esc(ebayL.url)}" target="_blank" rel="noopener sponsored" title="${esc(linkTag(ebayL))}">${esc(tr('Ventes eBay'))}</a>${ebayL.partner ? ' · ' + esc(F('lien partenaire')) : ''}</span>${cmLinks(c)}</div>
      </div>`;
    }
    if (id === 'live') {
      return liveBlock(e && e.mid, e && e.kind === 'ordre');
    }
    if (id === 'courbe') {
      const { pts, label, pc, days, av } = curvePts(c);
      if (pts.length < 2) return '';
      return `<div class="lv-block lv-curve">${av ? `<div class="hp" style="margin-bottom:6px">${HIST_PER.map(([n, l]) => B(days === n, 'hp', n, tr(l), av.includes(n) ? '' : `disabled title="${tr('Pas encore assez de jours relevés')}"`)).join('')}</div>` : ''}<div class="between"><span class="small">${esc(label)}</span>${pc != null ? `<b class="num small ${!pc ? '' : pc > 0 ? 'gain' : 'loss'}">${pc > 0 ? '▲ +' : pc < 0 ? '▼ ' : ''}${pc} %</b>` : ''}</div>${lineChart(pts, 'Courbe des prix', { labels: pts.some(p => p[3]) })}${pts.some(p => p[3]) && typeof histCles === 'function' ? histCles(pts) : ''}</div>`;
    }
    if (id === 'collection') {
      const own = collection.filter(it => it.key === c.key);
      const n = own.reduce((s, it) => s + (it.qty || 1), 0);
      return `<div class="lv-block"><div class="between"><b style="font-size:var(--t-m)">Dans ma collection</b><button type="button" class="linkbtn" data-lv="add">+ Ajouter</button></div><div class="small" style="margin-top:2px">${n ? F(n > 1 ? '{0} exemplaires : {1}' : '{0} exemplaire : {1}', n, own.map(it => langueH(it.lang) + ' ' + (it.grader ? esc(tr(it.grader) + ' ' + (it.grade || '')) : etatH(it.cond))).join(', ')) : tr('Tu ne l’as pas encore.')}${wished(c.key) && wished(c.key).max != null ? ' · ' + esc(F('prix max de ton envie : {0}', money(wished(c.key).max))) : ''}</div></div>`;
    }
    return '';
  }
  function customPanel() {
    return `<div class="lv-block"><div class="between"><b>Ce que la fenêtre affiche</b><button type="button" class="btn small primary" data-lv="custom">OK</button></div>
      <div class="lv-list" style="margin-top:8px">${L.blocks.map(([id, on], i) => `<div class="line"><label class="mid row" style="gap:8px"><input type="checkbox" data-lv-block="${id}" ${on ? 'checked' : ''}> ${esc(BLOCKS.find(b => b[0] === id)[1])}</label><button type="button" class="iconbtn sm" data-lv="up" data-v="${i}" aria-label="Monter" ${i ? '' : 'disabled'}>↑</button><button type="button" class="iconbtn sm" data-lv="down" data-v="${i}" aria-label="Descendre" ${i < L.blocks.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('')}</div>
      <label class="row small" style="gap:8px;margin-top:10px"><input type="checkbox" data-lv-compact="1" ${L.compact ? 'checked' : ''}> Affichage serré (petite fenêtre)</label></div>`;
  }

  /* ---------- Produits scellés (boosters, displays, ETB…) : data/sealed.json, cotes Cardmarket ---------- */
  const sealedMode = () => PKM && L.kind === 'scelles';
  // Mots français → mots des noms Cardmarket (anglais)
  // (la catégorie française « Displays, ETB, Coffrets, Tins… » est déjà dans le texte de chaque produit)
  const SEAL_WORDS = { 'coffret dresseur d elite': 'etb', 'elite trainer box': 'etb', 'booster box': 'displays', 'boite de boosters': 'displays', pokebox: 'tins', 'mini tin': 'mini tin' };
  let SH = null;
  // Pour chaque produit : son nom, sa catégorie, et le nom de son set dans toutes les langues (« Évolutions Prismatiques » → « Prismatic Evolutions »)
  function sealedHay() {
    if (SH || !SEALED || !DB) return SH;
    const sets = DB.sets.filter(x => x.name && x.name.en && x.name.en.length >= 3 && x.reg === 'en').map(x => [norm(x.name.en), Object.values(x.name).filter(Boolean).map(norm).join(' ')]);
    SH = new Map(SEALED.items.map(x => { const n = norm(x.name); let extra = ''; for (const [en, all] of sets) if (n.includes(en)) extra += ' ' + all; return [x.id, ' ' + x.hay + ' ' + extra + ' ']; }));
    return SH;
  }
  function sealedFind(q) {
    const H = sealedHay(); if (!H) return [];
    let t = ' ' + norm(q).replace(/[^a-z0-9]+/g, ' ') + ' ';
    for (const [fr, en] of Object.entries(SEAL_WORDS)) t = t.replace(' ' + fr + ' ', ' ' + en + ' ');
    const toks = t.split(' ').filter(w => w.length >= 2); if (!toks.length) return [];
    // Chaque mot doit commencer un mot du produit ; le produit le plus simple (nom le plus court) d'abord
    return SEALED.items.filter(x => { const h = H.get(x.id); return toks.every(w => h.includes(' ' + w)); })
      .sort((a, b) => a.name.length - b.name.length || (b.added || '').localeCompare(a.added || '')).slice(0, 30);
  }
  // Lecture d'une boîte : on compte les mots lus présents dans chaque produit (nom du set, type de produit)
  const STOP = new Set(['pokemon', 'card', 'cards', 'game', 'trading', 'jeu', 'cartes', 'carte', 'collectionner', 'the', 'and', 'with', 'contains', 'contient', 'ages', 'nintendo', 'creatures', 'gamefreak']);
  function sealedMatch(text) {
    const H = sealedHay(); if (!H) return [];
    const words = [...new Set(norm(text).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !STOP.has(w)))];
    if (!words.length) return [];
    const sc = SEALED.items.map(x => { const h = H.get(x.id); return [x, words.filter(w => h.includes(' ' + w)).length]; }).filter(x => x[1] > 0);
    if (!sc.length) return [];
    const top = Math.max(...sc.map(x => x[1]));
    return sc.filter(x => x[1] === top).map(x => x[0]).sort((a, b) => a.name.length - b.name.length).slice(0, 20);
  }
  // Ce que l'on regarde (langue, état ou note, édition), pour ses ventes réussies sur eBay
  const ventesOpt = c => ({ lang: st.lang, cond: L.cond, note: L.graded ? L.grader + ' ' + L.grade : '', ed1: st.first && !!(c.f & 2) });
  // Mon max (mon-max.js) : le pourcentage choisi, ou le montant écrit pour cette carte (st.maxE, en euros) ; null tant que rien n'est choisi
  const maxPct = () => CallItMax.pct();
  const maxE = ref => st.maxE && st.maxE.k === st.key ? st.maxE.v : ref && maxPct() ? ref * maxPct() / 100 : null;
  /* ---------- Carte trouvée : même présentation que la bulle du téléphone (validée le 11/12/2026) ----------
     Carte à gauche (PC) ; à droite cote + courbe, Mon max en gros, prix annoncé, prix eBay par état (ou note), boutons. */
  const P = () => window.CallItPrix || null;
  const MARQUE = `<b class="call">Call</b><span class="it">It!</span>`;
  const NOTE_OK = ['10', '9', '8', '7'];
  // Nom de la langue sur sa pastille ; le code seul sur un petit écran ou pour un nom très long (« Chinois traditionnel »)
  const nomLang = l => { const x = LANG[l] || { name: l, short: l }, n = tr(x.name); return n.length > 11 ? esc(x.short) : `<span class="bl-lg">${esc(n)}</span><span class="bl-lc" aria-hidden="true">${esc(x.short)}</span>`; };
  function v10Data(c) {
    if (!st.lang && typeof prefLang === 'function') st.lang = prefLang(c); // une seule langue partout : cote, prix eBay, offres Cardmarket
    const l = st.lang || 'en', Px = P();
    if (Px && !st.ebw) { st.ebw = true; Px.quandPret(() => { if (!root || !st.key) return; const f = document.activeElement; if (f && f.tagName === 'INPUT' && root.contains(f)) { st.redraw = true; return; } draw(); }); }
    const d0 = Px ? Px.annonces(c, l) : null, d = d0 === 'attente' ? null : d0;
    return { l, d0, d };
  }
  // Référence de « Mon max » et du verdict : prix eBay de la note choisie s'il y a 3 annonces, sinon notre estimation
  function v10Ref(c, e, d) {
    if (L.graded && P() && NOTE_OK.includes(L.grade)) {
      const g = P().prixNotes(d, L.grader).find(x => String(x.n0) === L.grade);
      if (g && g.v && g.n >= 3) return { v: g.v, ebay: true };
    }
    return e ? { v: e.mid, range: e.kind === 'ordre' } : null;
  }
  function v10Html(c) {
    const e = estimate(c), Px = P(), { l, d0, d } = v10Data(c), ref = v10Ref(c, e, d);
    st.ref = [ref && ref.v, ref && ref.range];
    const s = curvePts(c), sp = !(ref && ref.ebay) && s && s.pts.length > 1 && s.pc != null && Px ? Px.sparkBloc(s, 'l' + c.key) : '';
    const perL = n => { const x = HIST_PER.find(q => q[0] === n); return x ? tr(x[1]) : n + ' j'; };
    const coteTxt = ref && ref.ebay ? eur(ref.v) : !e ? '—' : e.kind === 'ordre' ? `${eurR(e.lo)} – ${eurR(e.hi)}` : eur(e.mid);
    const lab = !e || !L.graded ? F('Cote {0}', MARQUE) : ref && ref.ebay ? esc(F('Prix {0}', L.grader + ' ' + L.grade.replace('.', ','))) : esc(tr('Estimation'));
    const mx = maxE(ref && ref.v), libre = !!(st.maxE && st.maxE.k === st.key), sigle = userCur() === 'EUR' ? '€' : userCur();
    if (st.v10p === undefined && ref && CallItMax.demande()) st.v10p = 'max'; // la question, une seule fois
    const vend = !e && !ref && CallItVentes.sansCote(c, st.first);
    const sous = libre ? tr('montant choisi') : ref && maxPct() ? (L.graded ? F('{0} % du prix {1}', maxPct(), L.grader + ' ' + L.grade.replace('.', ',')) : F('{0} % de la cote', maxPct())) : '';
    const kc = `<div class="bl-k10${!vend && s && s.av && s.pts.length > 1 && s.pc != null ? ' lv10-courbe' : ''}"><div class="bl-k10-c bl-k10-cote"><span class="bl-k10-l">${vend ? esc(tr('1re édition')) : lab}</span>${vend ? `<span class="lv10-ventes">${CallItVentes.texte(c, ventesOpt(c))}</span>` : `<button type="button" class="bl-k10-f" data-lv="fiche"><b class="num">${coteTxt}</b>${sp}</button>`}${s && s.av && !vend ? `<span><button type="button" class="bl-pill bl-per" data-lv="v10p" data-v="per">${perL(s.days)} ▾</button></span>` : ''}</div>
      <button type="button" class="bl-k10-c" data-b="maxp" data-lv="v10p" data-v="max"><span class="bl-k10-l">${esc(tr('Mon max'))}</span><span class="bl-k10-v"><b class="num g" id="lv-maxv">${mx != null ? eur(mx) : '—'}</b><span class="bl-pc">${libre ? esc(sigle) : maxPct() ? maxPct() + ' %' : esc(tr('Choisir'))} ▾</span></span><span class="bl-k10-s">${sous}</span></button></div>`;
    const pan = st.v10p === 'per' && s && s.av ? `<div class="bl-rg">${HIST_PER.map(([n, t]) => `<button type="button" class="bl-opt${s.days === n ? ' on' : ''}" data-lv="hp" data-v="${n}"${s.av.includes(n) ? '' : ' disabled'}>${esc(tr(t))}</button>`).join('')}</div>`
      : st.v10p === 'max' ? `<div class="bl-rg">${vend ? '' : [60, 70, 80, 90].map(v => `<button type="button" class="bl-opt${!libre && maxPct() === v ? ' on' : ''}" data-lv="v10pct" data-v="${v}">${v} %</button>`).join('')}${vend ? '' : `<label class="bl-eur"><input id="lvpct" type="number" inputmode="numeric" min="5" max="200" value="${libre ? '' : maxPct() || ''}" aria-label="${esc(tr('Pourcentage de la cote'))}"><span>%</span></label>`}<label class="bl-eur${vend ? ' big' : ''}"><input id="lvmax" type="number" inputmode="decimal" min="0" value="${libre ? Math.round(toUser(st.maxE.v)) : ''}" aria-label="${esc(tr('Montant maximum'))}"><span>${esc(sigle)}</span></label></div>`
      : st.v10p === 'lang' ? `<div class="bl-rg bl-wrap">${lvLangs(c).map(x => `<button type="button" class="bl-opt${x === l ? ' on' : ''}" data-lv="lang" data-v="${x}">${(Px && Px.FLAG[x]) || ''} ${esc(tr((LANG[x] || { name: x }).name))}</button>`).join('')}</div>`
      : st.v10p === 'soc' ? `<div class="bl-rg">${(Px ? Px.SOCS : ['PSA']).map(x => `<button type="button" class="bl-opt${x === L.grader ? ' on' : ''}" data-lv="grader" data-v="${x}">${x}</button>`).join('')}</div>` : '';
    const ench = `<div class="lv10-ench"><label for="lvlp">${esc(tr('Prix annoncé'))}</label><span class="lv10-in"><input id="lvlp" inputmode="decimal" placeholder="0" value="${esc(st.livePrice)}"><span>${esc(userCur() === 'EUR' ? '€' : userCur())}</span></span><span id="lv-verdict">${v10Verdict()}</span></div>${bidCtl()}`;
    const cond = k => `--c:${COND_COL[k]};--t:${(Px && Px.COND_TXT[k]) || '#fff'}`;
    const cells = !Px || vend && !L.graded ? '' : L.graded
      ? Px.prixNotes(d, L.grader).map(p => `<button type="button" class="bl-lv-p${p.est || !p.v ? ' est' : ''}${String(p.n0) === L.grade ? ' vu' : ''}" data-lv="grade" data-v="${p.n0}"><i class="bl-cnd gr">${esc(p.k)}</i><b class="num">${p.v ? eur(p.v) : '—'}</b><span class="n">${p.n ? F('{0} ann.', p.n) : esc(tr('aucune'))}</span></button>`).join('')
      : Px.prixEtats(c, l, d).map(p => `<button type="button" class="bl-lv-p${p.est ? ' est' : ''}${p.k === L.cond ? ' vu' : ''}" data-lv="cond" data-v="${p.k}"><i class="bl-cnd" style="${cond(p.k)}">${p.k}</i><b class="num">${p.v ? (p.est ? '<small>≈</small>' : '') + eur(p.v) : '—'}</b><span class="n">${p.est ? esc(tr('estimé')) : F('{0} ann.', p.n)}</span></button>`).join('');
    const nb = d ? (L.graded ? Object.values((d.notes || {})[L.grader] || {}).reduce((a, x) => a + x.n, 0) : (d.brutes || {}).n || 0) : null;
    const src = `<span class="bl-src-t">${d0 === 'attente' ? esc(tr('Annonces eBay…')) : nb ? F(nb > 1 ? '{0} annonces eBay en achat immédiat' : '{0} annonce eBay en achat immédiat', nb) : esc(tr('Pas d’annonce eBay : notre estimation'))}</span>`;
    const langBtn = `<button type="button" class="bl-pill" data-lv="v10p" data-v="lang">${(Px && Px.FLAG[l]) || ''} ${nomLang(l)} ▾</button>`;
    const segB = (on, lv, t) => `<button type="button" class="${on ? 'on' : ''}" data-lv="${lv}" data-t="${esc(tr(t))}">${esc(tr(t))}</button>`;
    const seg = `<span class="bl-seg">${segB(!L.graded, 'raw', 'Non gradée')}${segB(L.graded, 'gradee', 'Gradée')}</span>`;
    const eb = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(ebayQuery(c, l) + (st.first && (c.f & 2) ? ' 1st edition' : '') + (L.graded ? ' ' + L.grader + ' ' + L.grade : ''))}&LH_BIN=1`);
    const lg = st.lang && CM_LANG[st.lang] ? st.lang : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], L.graded ? 'NM' : L.cond) + (st.first && (c.f & 2) ? '&isFirstEd=Y' : '') + (L.reverse ? '&isReverseHolo=Y' : '')
      : `https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}`;
    const filtre = L.graded ? (lg ? langueH(lg) : esc(tr('Toutes langues'))) : filtreH(lg, L.cond, tr('Toutes langues'));
    const plus = `<button type="button" class="bl-pill" data-lv="more" aria-expanded="${!!st.more}">${esc(tr('Plus de choix'))} ${st.more ? '▴' : '▾'}</button>`;
    const al = alertOf(c);
    const tete = `<div class="lv10-h"><b>${esc(cardName(c, st.lang || undefined))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}${year(c.set) ? ' · ' + year(c.set) : ''}${rarFr(c) ? ' · ' + rarH(c) : ''}</span></div>`;
    const liensCarte = `<div class="lv10-lk"><button type="button" class="linkbtn" data-lv="fiche">${esc(tr('Fiche complète'))}</button><button type="button" class="linkbtn lv-coeur${wished(c.key) ? ' on' : ''}" data-lv="wish" aria-pressed="${wished(c.key)}">${icon('heart', 16)}${esc(tr('Mes envies'))}</button></div>`;
    if (st.eu === c.key) return `<div class="lv10"><div class="lv10-img"><div class="lv10-ph">${cimg(c, { lang: st.lang || undefined })}</div><div class="lv10-hm">${tete}</div></div><div class="lv10-main"><div class="lv10-hp">${tete}</div>${v10Eu(c, mx)}</div></div>`;
    return `<div class="lv10"><div class="lv10-img"><button type="button" class="lv10-ph" data-lv="fiche" aria-label="${esc(tr('Ouvrir la fiche'))}">${cimg(c, { lang: st.lang || undefined })}</button><div class="lv10-hm">${tete}${liensCarte}</div><div class="lv10-lkp">${liensCarte}</div></div>
      <div class="lv10-main"><div class="lv10-hp">${tete}</div>${iaVarNote(c)}${kc}${pan && (st.v10p === 'per' || st.v10p === 'max') ? pan : ''}${al ? `<div class="lv-alert">${esc(al)}</div>` : ''}${ench}
        ${cells ? `<div class="bl-lv-prix">${cells}</div>` : ''}<div class="bl-src">${src}${L.graded ? `<button type="button" class="bl-pill" data-lv="v10p" data-v="soc">${esc(L.grader)} ▾</button>` : ''}${langBtn}</div>${st.v10p === 'soc' || st.v10p === 'lang' ? pan : ''}
        <div class="lv10-opts">${seg}${plus}</div>
        ${st.more ? `<div class="lv10-more">${condChipsHtml(c)}</div>` : ''}
        <div class="bl-b10"><button type="button" class="btn small soft" data-lv="eu">${esc(tr('Je l’ai eu !'))}</button><button type="button" class="btn small primary" data-lv="clear">${esc(tr('Carte suivante'))}</button></div>
        ${Px ? Px.boutonsAchat(eb, cm, filtre) : ''}</div></div>`;
  }
  // Verdict du prix annoncé, en une pastille à côté du champ
  function v10Verdict() {
    const [ref] = st.ref || [], v = parseNum(st.livePrice), m = maxE(ref); if (v == null || !ref && !m) return '';
    if (!m) return `<span class="lv10-ok nu">${esc(F('{0} % de la cote', Math.round(v / toUser(ref) * 100)))}</span>`; // pas de max : le prix se lit par rapport à la cote
    const mx = prixAff(m), dd = v - mx; // le max que l'on lit juste au-dessus
    if (dd <= 0) return `<span class="lv10-ok">${esc(F('Bonne affaire, {0} sous ton max', money(-dd, userCur())))}</span>`;
    return `<span class="lv10-ok ko">${esc(F('{0} au-dessus de ton max', money(dd, userCur())))}</span>`;
  }
  // « Je l'ai eu ! » : prix payé, état ou note, puis ajout à la collection avec le feu d'artifice
  function v10Eu(c, mx) {
    const cur = userCur() === 'EUR' ? '€' : userCur(), pv = parseNum(st.livePrice);
    const paye = st.paye != null ? st.paye : pv != null ? pv : mx != null ? Math.round(prixAff(mx)) : '';
    const Px = P(), cond = k => `--c:${COND_COL[k]};--t:${(Px && Px.COND_TXT[k]) || '#fff'}`;
    const choix = L.graded ? NOTE_OK.map(n => `<button type="button" class="bl-opt${L.grade === n ? ' on' : ''}" data-lv="grade" data-v="${n}">${esc(L.grader)} ${n}</button>`).join('')
      : ['NM', 'EX', 'GD', 'LP'].map(k => `<button type="button" class="bl-cndb${L.cond === k ? ' on' : ''}" style="${cond(k)}" data-lv="cond" data-v="${k}">${k}</button>`).join('');
    return `<div class="small">${esc(tr('Je l’ai eu ! Ajoute-la à ta collection.'))}</div>
      <div class="lv10-ench"><label for="lvpaye">${esc(tr('Payé'))}</label><span class="lv10-in"><input id="lvpaye" inputmode="decimal" value="${esc(String(paye))}"><span>${esc(cur)}</span></span></div>
      <div class="bl-rg bl-wrap">${choix}</div>
      <div class="bl-b10"><button type="button" class="btn small soft" data-lv="eufin">${esc(tr('Annuler'))}</button><button type="button" class="btn small bl-add" data-lv="euok"><span>${esc(tr('Ajouter à'))} ${MARQUE}</span></button></div>`;
  }
  function v10Ajouter(c) {
    const inp = root && root.querySelector('#lvpaye'), p = inp ? parseNum(inp.value) : null;
    const lg = st.lang || (typeof prefLang === 'function' ? prefLang(c) : 'en');
    collection.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: c.key, lang: lg, cond: L.graded ? 'NM' : L.cond, rev: !!L.reverse,
      grader: L.graded ? L.grader : '', grade: L.graded ? L.grade : '', val: null, qty: 1, paid: p != null && p >= 0 ? p : null, cur: userCur(), date: new Date().toISOString().slice(0, 10), note: '' });
    saveCol(); if (typeof recordHistory === 'function') recordHistory();
  }
  function verdictHtml(ref, range) {
    const v = parseNum(st.livePrice); if (v == null || !ref) return '';
    const R = toUser(ref), d = v / R - 1, m = maxE(ref), mx = m ? prixAff(m) : 0;
    const [txt, cls] = !m && d <= 0.02 ? [d < -0.05 ? 'Sous la cote' : 'Proche de la cote', ''] : m && v <= mx ? ['Sous ton prix max', 'gain'] : d <= 0.02 ? ['Au-dessus de ton max', ''] : d <= 0.15 ? ['Un peu cher', 'loss'] : ['Cher', 'loss'];
    return `<div class="lv-verdict ${cls}"><b>${txt}</b> · ${esc(F(range ? '{0} % de la fourchette (milieu)' : '{0} % de la cote', Math.round(v / R * 100)))}${v <= mx ? ' · ' + esc(F('marge encore {0}', money(mx - v, userCur()))) : ''}</div>`;
  }
  function liveBlock(ref, range) {
    st.ref = [ref, range];
    const mx = maxE(ref) ? eur(maxE(ref)) : '—';
    return `<div class="lv-block"><div class="lv-max"><span>Mon prix max</span><input id="lvpct" inputmode="numeric" aria-label="Pourcentage de la cote" value="${maxPct() || ''}"><span>% de la cote =</span><b class="num" id="lv-maxv">${mx}</b></div>
      <label class="field">${esc(F('Enchère ou prix du live ({0})', userCur()))}<input id="lvlp" inputmode="decimal" placeholder="tape le prix annoncé" value="${esc(st.livePrice)}"></label>${bidCtl()}<div id="lv-verdict">${verdictHtml(ref, range)}</div></div>`;
  }
  const sRow = x => `<button type="button" class="line lv-res" data-lv="spick" data-v="${x.id}"><span class="thumb seal">${SEAL_ICON(x.catFr)}</span><span class="mid"><b>${esc(x.name)}</b><span>${esc(tr(x.catFr))}${x.asia ? ' · ' + tr('Asie') : ''}${x.added && x.added > '2008' ? ' · ' + x.added.slice(0, 4) : ''}</span></span><span class="px"><b class="num">${sPrice(x) ? eur(sPrice(x)) : '—'}</b></span></button>`;
  function sealedBody() {
    if (!SEALED) { loadSealed().then(() => { if (SEALED && sealedMode()) draw(); }); return `<div class="note">Chargement des produits scellés…</div>`; }
    const q = st.q.trim(), x = st.sid != null ? SEALED.byId.get(st.sid) : null;
    if (x) {
      const p = sPrice(x);
      return `<div class="lv-block" style="margin-top:10px"><div class="row" style="gap:12px;align-items:flex-start"><span class="lv-seal">${SEAL_ICON(x.catFr)}</span><div style="flex:1;min-width:0"><b class="lv-name">${esc(x.name)}</b><div class="small">${esc(tr(x.catFr))}${x.asia ? ' · ' + tr('version asiatique') : ''}${x.added && x.added > '2008' ? ' · ' + x.added.slice(0, 4) : ''}</div>
        <div class="row" style="gap:10px;margin-top:6px;flex-wrap:wrap"><button type="button" class="linkbtn" data-lv="sfiche">Fiche complète</button><button type="button" class="linkbtn" data-lv="sclear">Autre produit</button></div></div></div>
        <div class="lv-price" style="margin-top:8px"><div class="lv-big num">${p ? eur(p) : '—'}</div><div class="small">${p ? 'Cote Cardmarket (tendance), produit scellé, toutes langues' : 'Pas encore de cote Cardmarket pour ce produit'}</div></div>
        <div class="lv-mini"><span>Prix bas <b class="num">${eur(x.low)}</b></span></div>
        ${x.asia ? `<div class="small" style="margin-top:6px">${esc(tr(ASIA_NOTE))}.</div>` : ''}</div>
        ${liveBlock(p, false)}`;
    }
    const list = st.sres && st.sres.length ? st.sres : (q.length >= 2 ? sealedFind(q) : []);
    if (list.length) return `<div class="lv-list">${list.map(sRow).join('')}</div>`;
    if (q.length >= 2) return `<div class="note">${esc(F('Aucun produit trouvé pour « {0} ». Essaie le nom anglais du set ou un autre mot (booster, display, ETB, coffret, tin).', q))}</div>`;
    return `<div class="note">Tape le set et le type de produit (ex. « 151 display », « ETB Évolutions Prismatiques ») ou prends la boîte en photo : la cote Cardmarket du produit s’affiche tout de suite.</div>`;
  }

  /* ---------- Dessin (sans toucher au champ de recherche, pour ne pas perdre la saisie) ---------- */
  let root = null;
  // Prix long ou petit écran : la courbe passe sous le prix, et sa durée se met à côté d'elle au lieu d'ajouter une ligne ; gradée ou non,
  // le bloc garde ainsi la même hauteur et le sélecteur ne bouge pas (25/12/2026)
  function courbeDessous(bd) {
    const k = bd.querySelector('.lv10 .bl-k10'), f = k && k.querySelector('.bl-k10-f'), b = f && f.querySelector('b'); if (!b) return;
    const h = b.offsetHeight; // une fourchette (« 858 € – 2 060 € ») tient dans sa case, sur une ligne de même hauteur
    for (let t = 21; t > 12 && b.offsetWidth > f.parentElement.clientWidth - 28; t--) b.style.cssText = `font-size:${t}px;line-height:${h}px`;
    const cb = f.querySelector('.bl-k10-cb'), per = k.querySelector('.bl-per');
    if (cb && per) k.classList.toggle('lv10-large', cb.offsetTop >= b.offsetTop + b.offsetHeight && cb.offsetWidth + per.offsetWidth < f.parentElement.clientWidth - 24);
  }
  function draw() {
    if (!root) return;
    root.classList.toggle('compact', !!L.compact);
    const sc = root.querySelector('#lv-scan'), bd = root.querySelector('#lv-body');
    const hp = root.querySelector('#lv-help'); if (hp) hp.innerHTML = helpHtml();
    if (sc) sc.innerHTML = scanBar();
    if (sealedMode() && SEALED && !SH) sealedHay();
    if (bd) { bd.innerHTML = body(); courbeDessous(bd); }
    if (st.picking) setupPicker();
    if (pipWin && typeof i18nApply === 'function') i18nApply(root); // la fenêtre flottante n'est pas suivie par la traduction automatique
  }
  function mount(target) {
    try { localStorage.setItem('callit.liveAt', String(Date.now())); } catch (e) {}
    iaFlagFromUrl();
    target.innerHTML = shell(); root = target.querySelector('#live-root'); bind(root); draw();
    if (target.id === 'app' && typeof tabs === 'function') target.insertAdjacentHTML('beforeend', `<div class="barre-ordi">${tabs('')}</div>`); // barre du haut sur ordinateur (17/12/2026)
    if (PKM && !SEALED) setTimeout(() => whenIdle(() => { if (PKM && isLive()) loadSealed(); }), 800); // « Scellés » prêt d'avance (25/12/2026)
    // Liens partenaires eBay (encheres.js, chargé après live.js) : on redessine dès qu'ils sont là, sinon la commission est perdue
    if (!window.callitPartnerLink) { const again = () => { if (window.callitPartnerLink && root) draw(); }; if (document.readyState === 'complete') setTimeout(again, 0); else window.addEventListener('load', again, { once: true }); }
  }

  /* ---------- Écran partagé : on ne prend une image QUE sur clic ---------- */
  let scr = null, scrVideo = null;
  async function share() {
    try {
      scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include' });
      const tr = scr.getVideoTracks()[0];
      tr.addEventListener('ended', () => { scr = null; scrVideo = null; draw(); });
      scrVideo = document.createElement('video'); scrVideo.muted = true; scrVideo.playsInline = true; scrVideo.srcObject = scr; await scrVideo.play().catch(() => {});
      toast('Live connecté. Clique sur « Scanner » quand la carte est montrée.');
    } catch (e) { scr = null; }
    draw();
  }
  function stopShare() { stopFollow(); if (scr) scr.getTracks().forEach(t => t.stop()); scr = null; scrVideo = null; draw(); }
  async function frame() {
    const tr = scr && scr.getVideoTracks()[0]; if (!tr) return null;
    if (window.ImageCapture) { try { return await new ImageCapture(tr).grabFrame(); } catch (e) {} }
    if (!scrVideo || !scrVideo.videoWidth) return null;
    const cv = document.createElement('canvas'); cv.width = scrVideo.videoWidth; cv.height = scrVideo.videoHeight; cv.getContext('2d').drawImage(scrVideo, 0, 0); return cv;
  }
  // Découpe la zone choisie, l'agrandit et la passe en gris contrasté pour la lecture
  function prep(src, zone) {
    const W = src.width, H = src.height;
    const z = zone || { x: 0, y: 0, w: 1, h: 1 };
    const sx = z.x * W, sy = z.y * H, sw = Math.max(8, z.w * W), sh = Math.max(8, z.h * H);
    const k = Math.min(3, 1600 / Math.max(sw, sh));
    const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    const g = cv.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }
  // La zone lue, en couleur (pour la comparaison du dessin)
  function zoneColor(src, zone) {
    const W = src.width, H = src.height, z = zone || { x: 0, y: 0, w: 1, h: 1 };
    const sx = z.x * W, sy = z.y * H, sw = Math.max(8, z.w * W), sh = Math.max(8, z.h * H), k = Math.min(1, 1200 / Math.max(sw, sh));
    const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    cv.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height); return cv;
  }
  /* Texte lu et dessin ensemble (fuseScan dans app/scan-photo.js). Carte sûre par le dessin : elle passe en tête et m.dessin = true
     (elle s'affiche tout de suite, comme quand le numéro est lu). Le format de m (nums, results) ne change pas. */
  function withDrawing(m, im) {
    if (!im || typeof fuseScan !== 'function') return m;
    const f = fuseScan({ nums: m.nums, results: m.results, sure: numHit(m) && m.results.filter(c => c.numN === m.results[0].numN).length === 1, langs: [] }, im);
    // Dessin sûr mais texte vide ou sans rapport (Yu-Gi-Oh! : même illustration dans plusieurs éditions) : ses éditions d'abord
    if (im.sure && im.group && im.group.length && !(f.sure && f.via === 'dessin')) {
      const eds = [...im.group, ...(typeof scanSoeurs === 'function' ? scanSoeurs(im.group) : [])];
      const top = m.results[0] && eds.includes(m.results[0]) && numHit(m) ? [m.results[0]] : [];
      return Object.assign({}, m, { results: [...new Set([...top, ...eds, ...m.results])].slice(0, 30), dessin: eds.length === 1 || top.length === 1 });
    }
    if (f === m || !f.results.length) return m;
    return Object.assign({}, m, { results: f.results, dessin: !!f.sure && f.via === 'dessin' });
  }
  let ocrReady = false;
  /* Croise tout ce qui a été lu : NUMÉRO (65/82), CODE DU SET (imprimé en lettres latines, ex. SV2a, S12a, même sur
     les cartes japonaises) et NOM (toutes langues). Le numéro + le code du set suffisent à trouver une carte japonaise
     sans lire le japonais. */
  /* h (facultatif) : ce que l'IA a vu en plus du texte. h.set = nom du set (reconnu au symbole, sous l'illustration),
     h.promo = mot PROMO ou étoile noire vus, h.edition1 = tampon « Edition 1 ». La recherche commence alors par ces cartes-là. */
  const setSkel = s => norm(s).replace(/^(pokemon|pokémon|ex) /, '').replace(/\b(set|the)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const isPromoSet = c => /promo/i.test(c.set.name.en || '');
  /* Nom du set écrit dans le texte, dans l'une de ses langues : sa longueur, 0 s'il n'y est pas. 31/12/2026, revue des parcours : seul le nom anglais
     comptait, « Dracaufeu Set de Base » donnait celui de Skyridge à 4 271 €. Le nom le plus long l'emporte (« Set de Base 2 »). */
  const SETS_DITS = { base1: ['Basis Set'], base4: ['Set de Base 2', 'Set Base 2', 'Basis Set 2', 'Grundset 2'] }, NOMS_SETS = new Map();
  const enMots = s => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  function setDit(s, mots) {
    let l = NOMS_SETS.get(s); if (!l) NOMS_SETS.set(s, l = [...new Set(Object.values(s.name || {}).concat(PKM && SETS_DITS[s.id] || []).map(enMots))].filter(n => n.length >= 6));
    return l.reduce((m, n) => (n.length > m && mots.includes(n) ? n.length : m), 0);
  }
  function liveMatch(text, h) {
    h = h || {};
    const m = matchScan(text), t = norm(text), up = ' ' + text.toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    const cand = new Map(m.results.map(c => [c.key, c]));
    // Ligne qui est exactement un nom de carte (ex. « Mew », donné par l'IA) : même un nom court compte
    const lines = new Set(text.split('\n').map(x => norm(x).trim()).filter(x => x.length >= 2 && x.length <= 40));
    const exactName = c => Object.values(c.n).some(n => lines.has(norm(n)));
    if (lines.size) for (const c of CARDS) { if (cand.size > 600) break; if (exactName(c)) cand.set(c.key, c); }
    if (m.nums.length) for (const c of CARDS) { if (cand.size > 400) break; if (m.nums.some(([a]) => a === c.numN)) cand.set(c.key, c); }
    // Cartes promo : pas de « 4/102 » mais un code (SWSH148, SM60, XY122, BW28, DP03, HGSS02, SVP 053, MEP 012)
    const pn = x => String(x).toLowerCase().replace(/^([a-z]*)0*(?=\d)/, '$1');
    const promos = [];
    // l'OCR confond souvent 0/O et 1/I : on corrige dans la partie chiffres
    const dg = x => String(+x.replace(/O/g, '0').replace(/[IL]/g, '1'));
    for (const r of up.matchAll(/ (SWSH|SM|XY|BW|HGSS|DP) ?([0-9OIL]{1,4}) /g)) if (/\d/.test(r[2])) promos.push([null, r[1].toLowerCase() + dg(r[2])]);
    for (const r of up.matchAll(/ (SVP|MEP)(?: [A-Z]{2})? ?([0-9OIL]{1,4}) /g)) if (/\d/.test(r[2])) promos.push([r[1].toLowerCase(), dg(r[2])]);
    // Mot PROMO (ou « Black Star ») vu : les anciennes promos n'ont qu'un numéro seul (« 17 », « No. 17 ») ; on cherche ce numéro
    // parmi les promos d'abord
    const hs = setSkel(h.set || '');
    const promoSeen = !!h.promo || / PROMO /.test(up) || /promo|black star/.test(hs);
    const lone = promoSeen ? [...new Set(text.split('\n').map(x => (x.match(/^\s*(?:no\.?\s*|n°\s*|#\s*)?(?:promo\s*)?0*(\d{1,3})\s*$/i) || [])[1]).filter(Boolean))] : [];
    for (const n of lone) promos.push(['*', n]);
    const promoHit = c => promos.some(([set, n]) => (!set || set === '*' || c.set.id === set) && isPromoSet(c) && pn(c.num) === n);
    if (promos.length) for (const c of CARDS) if (promoHit(c)) cand.set(c.key, c);
    // Set reconnu par l'IA (ex. « Fossil ») : les cartes de ce set au nom lu entrent toujours dans la liste
    const setIs = c => !!hs && hs.length >= 3 && setSkel(c.set.name.en || '') === hs;
    if (hs.length >= 3 && lines.size) for (const c of CARDS) if (setIs(c) && (exactName(c) || m.nums.some(([a]) => a === c.numN))) cand.set(c.key, c);
    // Numéro qui n'est pas « 4/102 » (ex. « R » de la Mew RGB, « TG05 », « H21 ») lu seul sur sa ligne : il compte s'il est celui de la carte
    const toks = new Set(text.split('\n').map(x => x.trim().toLowerCase().replace(/^(?:no\.?|n°|#)\s*/, '').replace(/^0+(?=\w)/, '')).filter(x => x && x.length <= 6 && /^[a-z0-9-]+$/.test(x) && !/^\d+$/.test(x)));
    const tokHit = c => toks.size > 0 && (toks.has(String(c.num).toLowerCase().replace(/^0+(?=\w)/, '')) || !!(c.imp && toks.has(c.numN)));
    const ed1 = !!h.edition1 || /\b(1st|first) edition\b|\bedition 1\b/.test(t);
    const mots = enMots(text), dieses = [...t.matchAll(/(?:#|n°)\s?0*(\d{1,3})(?![\d/])/g)].map(x => x[1]); // « #4 », comme sur les étiquettes PSA
    const codeIn = id => id && id.length >= 3 && /\d/.test(id) && up.includes(' ' + id.toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ');
    const scored = [...cand.values()].map(c => {
      let sc = 0;
      for (const [a, b] of m.nums) if (c.numN === a) { sc = Math.max(sc, 3 + (totN(c) === b.replace(/\D/g, '') ? 3 : 0)); }
      if (codeIn(c.set.id)) sc += 4;
      if (promos.length && promoHit(c)) sc += 6;
      if (tokHit(c)) sc += 4;
      // Nom du set lu (ou donné par l'IA, ex. « Gym Challenge ») ; les fiches Cardmarket seules (sans image) passent après
      const dit = c.set ? setDit(c.set, mots) : 0;
      if (dieses.includes(c.numN)) sc += 2;
      if (setIs(c)) sc += 5; else if (dit) sc += 3 + dit / 100;
      // Promo vue sans numéro lisible : les cartes promo d'abord
      else if (promoSeen && !lone.length && isPromoSet(c)) sc += 2;
      // Tampon 1re édition vu : seuls les sets qui ont eu une 1re édition (Wizards) gardent la tête
      if (ed1 && (c.f & 2)) sc += 2;
      if (c.x) sc -= 1;
      let nm = 0; for (const n of Object.values(c.n)) { const k = norm(n); if ((k.length >= 4 && t.includes(k)) || lines.has(k)) nm = Math.max(nm, 3 + k.length / 20); }
      // Nom lu en lettres latines sans code de set japonais : c'est une carte internationale (EN, FR, DE…)
      if (nm && c.set.reg === 'en') nm += 1;
      return [c, sc + nm];
    }).filter(x => x[1] >= 3);
    scored.sort((a, b) => b[1] - a[1] || ((basePrice(b[0]) || {}).v || 0) - ((basePrice(a[0]) || {}).v || 0));
    const top = scored.length ? scored[0][1] : 0, code = cartesDuCode(text); // code imprimé des autres jeux (« OP05-119 ») : ses cartes d'abord (app/recherche.js)
    return { nums: m.nums, text, code, dits: scored.filter(x => setDit(x[0].set, mots)).map(x => x[0].key), promo: !!(scored[0] && ((promos.length && promoHit(scored[0][0])) || tokHit(scored[0][0]))), results: [...new Set([...code, ...scored.filter(x => x[1] >= top - 2).map(x => x[0])])].slice(0, 30) };
  }
  // Le numéro lu correspond-il à la carte proposée en premier ?
  const numHit = m => !!(m.results[0] && (m.promo || m.nums && m.nums.some(([a]) => a === m.results[0].numN)));
  // Bande du bas (où est imprimé le numéro), agrandie et contrastée
  function bottomBand(cv) {
    const h = Math.round(cv.height * 0.22), y = cv.height - h, k = Math.min(3, 2400 / cv.width);
    const b = document.createElement('canvas'); b.width = Math.round(cv.width * k); b.height = Math.round(h * k);
    const g = b.getContext('2d'); g.filter = 'contrast(1.8)'; g.drawImage(cv, 0, y, cv.width, h, 0, 0, b.width, b.height); return b;
  }
  async function readImage(src, zone) {
    st.scan = { status: 'lecture', first: !ocrReady }; st.results = []; st.iaVar = null; st.iaZoom = null; draw();
    await waitOcr(); ocrBusy = true;
    try {
      st.shot = { src, zone };
      /* 30/11/2026 (retour : « il prend un screen de tout l'écran ») : sans zone choisie, on cherche d'abord la carte
         dans la capture et on ne lit qu'elle, remise droite ; puis le dessin seul, et le texte seulement s'il ne suffit pas. */
      let lu = src, z = zone;
      if (!zone && !sealedMode()) { const u = await cardZoom(src); if (u) { lu = await loadImg(u); z = null; } }
      st.tampImg = z ? null : lu; st.tampFor = ''; // photo gardée pour chercher les tampons de la carte choisie (zone choisie à la main : non)
      const cv = prep(lu, z);
      const prev = document.createElement('canvas'); const pk = Math.min(1, 360 / cv.width); prev.width = Math.round(cv.width * pk); prev.height = Math.round(cv.height * pk); prev.getContext('2d').drawImage(cv, 0, 0, prev.width, prev.height);
      const imP = !sealedMode() && GAME !== 'sport' && window.CallItEmpreinte && CallItEmpreinte.on() ? CallItEmpreinte.match(zoneColor(lu, z)).catch(() => null) : Promise.resolve(null);
      // Dessin net, une seule carte, loin de toutes les autres : réponse tout de suite, sans lire le texte (1 à 3 s de moins)
      const im0 = await imP;
      if (im0 && im0.sure && im0.group && im0.group.length === 1 && im0.best <= 40 && im0.gap >= 16 && typeof fuseScan === 'function') {
        const c = im0.group[0];
        showResult({ nums: [], text: '', results: [c, ...im0.list.map(x => x.c).filter(x => x !== c)].slice(0, 30), dessin: true }, prev.toDataURL('image/jpeg', 0.7));
        try { performance.mark('callit-live-fini'); } catch (e) {}
        return;
      }
      const w = await getOcr(); ocrReady = true;
      const { data } = await w.recognize(cv);
      let text = data.text || '';
      if (sealedMode()) { await showSealed(text, prev.toDataURL('image/jpeg', 0.7)); return; }
      let m = liveMatch(text);
      // Numéro pas lu (souvent : trop petit) : 2e lecture sur le bas de l'image, agrandi, en ne cherchant que des chiffres
      if (!numHit(m)) {
        try {
          const band = bottomBand(cv);
          await w.setParameters({ tessedit_char_whitelist: '0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', tessedit_pageseg_mode: '11' });
          const r2 = await w.recognize(band);
          text += '\n' + (r2.data.text || '');
          m = liveMatch(text);
        } catch (e) { /* on garde la 1re lecture */ }
        finally { try { await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' }); } catch (e) {} }
      }
      m = withDrawing(m, im0);
      showResult(m, prev.toDataURL('image/jpeg', 0.7));
      try { performance.mark('callit-live-fini'); } catch (e) {}
      // Rien trouvé par la lecture gratuite et une clé IA est là : l'IA prend le relais tout de suite (carte holo, penchée, petite…)
      if (!m.results.length && iaOn() && iaAuth()) setTimeout(aiScan, 0);
    } catch (e) { st.scan = { status: 'erreur', text: 'La lecture n’a pas marché. Réessaie, ou tape le nom.' }; draw(); }
    finally { ocrBusy = false; }
  }
  /* Tampons qui changent l'édition, regardés sur la capture une fois la carte trouvée (4/12/2026, comme le scan d'une carte) :
     « Edition 1 » (cartes Wizards qui existent en 1re édition) et Pikachu 25/30 ans (réimpressions Collection Classique). */
  async function tamponsLive(img) {
    const c = st.key && BYKEY.get(st.key), T = window.CallItTampon; if (!c || !T || !img) return;
    const key = st.key;
    if ((c.f & 2) && T.ed1) { let v = null; try { v = await T.ed1(img); } catch (e) { v = null; } if (st.key === key && v && v.score >= T.ED1_MIN) { st.first = true; st.ed1Vu = key; draw(); } }
    const tp = typeof scanTampons === 'function' ? scanTampons(c) : [];
    if (tp.length) {
      let v = null; try { v = await T.vu(img); } catch (e) { v = null; }
      if (st.key !== key || !(v && v.score >= 1)) return;
      if (tp.length === 1) { const lg = st.lang; pick(tp[0].key); st.lang = lg; st.tpVu = tp[0].key; }
      else st.alts = [...new Set([...tp.map(x => x.key), ...(st.alts || [])])];
      draw();
    }
  }
  async function showSealed(text, preview, via) {
    await loadSealed(); const r = sealedMatch(text), first = norm(text.split('\n')[0] || '');
    const exact = first && r.find(x => norm(x.name) === first); // l'IA donne souvent le nom exact du produit
    st.scan = { status: r.length ? 'scelles' : 'rien', preview, via }; st.sid = exact ? exact.id : r.length === 1 ? r[0].id : null; st.sres = r; st.q = '';
    const qi = root && root.querySelector('#lvq'); if (qi) { qi.value = ''; if (!r.length) qi.focus(); } draw();
  }
  function showResult(m, preview, via) {
    st.scanRead = m.dessin || !m.text ? null : { text: m.text, nums: m.nums }; // points à vérifier (scanCheck, app/fiche.js)
    {
      if (!m.results.length) {
        // Rien trouvé : on bascule tout de suite sur la recherche, avec le numéro lu s'il y en a un (le plus fiable)
        st.scan = { status: 'rien', preview, via }; st.key = null;
        st.q = m.nums && m.nums[0] ? m.nums[0][0] + '/' + m.nums[0][1] + ' ' : '';
        draw(); const qi = root && root.querySelector('#lvq'); if (qi) { qi.value = st.q; qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
        return;
      }
      st.scan = { status: 'fini', preview, via };
      st.q = ''; const qi = root && root.querySelector('#lvq'); if (qi) qi.value = '';
      if (numHit(m) || m.results.length === 1 || m.dessin || (m.code && m.code.length === 1 && m.code[0] === m.results[0])) {
        // Numéro lu : la plus probable s'affiche tout de suite ; les autres restent à un clic (« Pas celle-ci ? »)
        pick(m.results[0].key); st.alts = withSameName(m.results[0].key, m.results.slice(1, 6).map(c => c.key), 8); draw();
      } else {
        // Seul le nom est lu : beaucoup de versions possibles (ex. des dizaines de Mewtwo). On ne choisit pas au hasard :
        // on montre les versions avec leur image, les plus chères d'abord (les plus souvent montrées en live).
        const h = via === 'ia' && st.iaHint || {};
        const name = cardName(m.results[0]);
        // Même nom, avec ou sans « δ » (Delta Species) : « Draco » et « Draco δ » sont des versions de la même carte
        const bare = x => norm(x).replace(/\s*(δ|delta)\s*$/, '').trim(), same = m.results.filter(c => bare(cardName(c)) === bare(name));
        // Lu par l'IA : on garde aussi les versions sans le suffixe lu (« Latios ex » lu sur un Latios δ : le logo « EX » du set trompe)
        const root0 = bare(name).replace(/\s+(ex|gx|v|vmax|vstar|lv\.? ?x|prime|break)$/, '');
        const named = k => CARDS.filter(c => bare(cardName(c)) === k || bare(c.n.en || '') === k);
        if (via === 'ia' && root0 !== bare(name)) named(root0).forEach(c => same.push(c));
        const pool = m.code && m.code.length ? m.code : same.length ? named(bare(name)).concat(same) : m.results;
        const setHit = c => !!(h.set && h.set.length >= 4 && c.set && c.set.name && ([c.set.name.en, setName(c.set)].some(n => n && norm(n).replace(/^ex /, '') === h.set) || (h.skel && setSkel(c.set.name.en || '') === h.skel)));
        // L'IA a donné l'époque (style du cadre) ou vu le δ : les versions de cette époque d'abord, sinon les plus chères d'abord
        const yr = c => +year(c.set) || 0, dl = c => /δ/.test(cardName(c)) || /δ/.test(c.n.en || '');
        // Fiches Cardmarket seules (sans image) toujours après les vraies cartes
        // Langue lue par l'IA : carte internationale (EN, FR, IT…) → les sets japonais, coréens… passent après, et inversement
        const asia = l => ['ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id'].includes(l), regOff = c => h.lang && c.set && c.set.reg ? (asia(h.lang) !== (c.set.reg !== 'en') ? 60 : 0) : 0;
        const near = c => (c.x ? 200 : 0) + regOff(c) + (setHit(c) ? -40 : 0) + (h.delta && !dl(c) ? 50 : 0) + (h.ed1 && !(c.f & 2) ? 20 : 0) + (h.promo && !isPromoSet(c) ? 40 : 0) + (h.year && yr(c) ? Math.min(30, Math.abs(yr(c) - h.year)) : 0);
        const seen = new Set(); st.results = pool.filter(c => !seen.has(c.key) && seen.add(c.key)).sort((a, b) => near(a) - near(b) || ((basePrice(b) || {}).v || 0) - ((basePrice(a) || {}).v || 0)).slice(0, 24);
        st.key = null; st.scan.status = 'versions'; st.scan.name = name;
        draw();
        if (via === 'ia' && iaAuth() && st.shot && st.results.length > 1) aiVersions(name);
      }
    }
  }
  async function grab() {
    const f = await frame(); if (!f) { toast('Écran non disponible : reconnecte-le'); return; }
    readImage(f, L.zone);
  }
  function fileToImage(file) {
    return new Promise((ok, ko) => { const img = new Image(); img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(img.src), 1000); }; img.onerror = ko; img.src = URL.createObjectURL(file); });
  }

  /* ---------- Scan IA (TEST PERSONNEL, caché) ----------
     Visible seulement après avoir ouvert #/live?ia=1 sur l'appareil (#/live?ia=0 pour le cacher),
     ou en tapant « ia on » / « ia off » dans la recherche du Mode Live (pratique dans l'appli).
     La clé API Anthropic de l'utilisateur reste dans CE navigateur (localStorage), n'est jamais dans le code,
     jamais synchronisée (Supabase) ni affichée, et n'est envoyée qu'à api.anthropic.com.
     La version publique (CallIt! Pro) passera par un relais Supabase, clé rangée côté serveur. */
  const IA_FLAG = 'callit.liveIA', IA_KEY = 'callit.anthropicKey';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  /* Clé de l'appareil refusée (28/12/2026 : une clé avait expiré, l'analyse s'arrêtait là alors que le compte
     pouvait la faire) : mise de côté jusqu'au prochain chargement, l'appli passe par le compte. Elle n'est pas effacée. */
  let cleKo = null;
  const iaKey = v => { if (v !== undefined) { cleKo = null; return ls(IA_KEY, v); } const k = ls(IA_KEY); return k && k !== cleKo ? k : null; };
  const estRefusee = e => { const A = window.AnthropicSDK || {}; return !!(A.AuthenticationError && e instanceof A.AuthenticationError); };
  // Avant une analyse : la clé de l'appareil répond-elle encore ? (liste des modèles, gratuite.) Refusée : l'analyse part par le
  // compte dès le début, crédits et ticket compris. Vérifiée une fois par clé ; sans réponse, on ne conclut rien.
  let cleVue = null;
  async function cleVerifie() {
    const k = iaKey(); if (!k || cleVue === k) return;
    try {
      const r = await Promise.race([fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }), new Promise(ok => setTimeout(() => ok(null), 4000))]);
      if (r && r.status === 401) { cleKo = k; await relayCheck(true); } else if (r && r.ok) cleVue = k;
    } catch (e) { /* pas de réseau : l'analyse le dira elle-même */ }
  }
  // Testeurs : lecture IA offerte par CallIt!, via le relais Supabase « ia-relais » (la clé reste sur le serveur).
  // relay = réponse de ia_statut pour le compte connecté ({ testeur, reste, quota, reste_jour }), null tant qu'on ne sait pas.
  let relay = null, relayAt = 0, relayUser = null;
  // offre « testeur » (liste du test fermé) ou « gratuit » (30 lectures Rapide par mois pour tout compte connecté)
  const relayOn = () => !iaKey() && !!(relay && relay.testeur) && !(relay.reste <= 0);
  const iaFree = () => relayOn() && relay.offre === 'gratuit';
  // Lectures IA du mois toutes utilisées : on revient à la lecture sans IA, avec un mot pour dire quand elles reviennent
  const relayOut = () => !iaKey() && !!(relay && relay.testeur) && relay.reste <= 0;
  // Depuis le 29/11/2026, un seul solde de crédits pour toute l'IA (outils/supabase/credits.sql) : relay.credits
  const relayNote = () => !relay ? '' : relay.credits ? F('Crédits : {0}', relay.reste) : relay.offre === 'gratuit'
    ? F('Lectures restantes : {0} sur {1}', relay.reste, relay.quota) : F('Lectures offertes : {0} restantes', relay.reste);
  // Analyse complète payée d'avance (credits.js) : son ticket accompagne les appels au relais tant qu'elle tourne
  let anaTicket = null;
  const iaOn = () => ls(IA_FLAG) === '1' || relayOn();
  // Ce qu'on passe aux appels IA : la clé de l'appareil, ou « relais » pour passer par CallIt!
  const iaAuth = () => iaKey() || (relayOn() ? 'relais' : null);
  const relayUrl = () => (typeof SUPA === 'object' && SUPA.url ? SUPA.url : '') + '/functions/v1/ia-relais';
  async function relayToken() {
    try { const c = typeof supa === 'function' ? await supa() : null; if (!c) return null; const { data } = await c.auth.getSession(); return data && data.session ? data.session.access_token : null; } catch (e) { return null; }
  }
  // Demande au serveur si le compte connecté est testeur (au plus une fois toutes les 5 minutes, ou quand le compte change)
  async function relayCheck(force) {
    const uid = typeof me === 'object' && me ? me.id : null;
    if (iaKey()) return;
    if (!uid) { if (relay) { relay = null; draw(); } relayUser = null; return; }
    if (!force && relayUser === uid && Date.now() - relayAt < 300000) return;
    relayUser = uid; relayAt = Date.now();
    const tok = await relayToken(); if (!tok) return;
    try {
      const r = await fetch(relayUrl(), { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ statut: true }) });
      const j = r.ok ? await r.json() : null; const was = JSON.stringify(relay), dispo = relayOn();
      relay = j && (j.acces || j.testeur) ? j : null;
      if (JSON.stringify(relay) !== was) draw();
      // Une page de centrage ou d'analyse ouverte avant cette réponse propose encore le compte gratuit : on la redessine
      if (relayOn() !== dispo && /^#\/(scanner|centrage|ma-carte|analyse)\b/.test(location.hash) && typeof render === 'function') render();
    } catch (e) {}
  }
  // Un appel « messages » : avec la clé de l'appareil (SDK officiel), ou par le relais
  async function iaCall(key, body) {
    if (key !== 'relais') {
      const Anthropic = await loadSdk();
      const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 });
      try { return await client.messages.create(body); }
      catch (e) {
        if (!estRefusee(e)) throw e;
        cleKo = key; await relayCheck(true);
        // Une lecture simple repart par le compte ; une analyse se paie d'avance, elle est à relancer
        if (enAnalyse || !relayOn()) throw e;
        return iaCall('relais', Object.assign({}, body, { model: iaModel() }));
      }
    }
    const tok = await relayToken(); if (!tok) throw new Error('relais:connexion');
    const tk = anaTicket; if (tk) body = Object.assign({}, body, { ticket: tk });
    let r;
    try { r = await fetch(relayUrl(), { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('relais:reseau'); }
    const left = tk ? null : r.headers.get('X-CallIt-Reste'); if (left != null && left !== '' && relay) { relay.reste = +left; relay.reste_jour = Math.max(0, (relay.reste_jour || 1) - 1); if (relay.reste <= 0) setTimeout(draw, 0); }
    const j = await r.json().catch(() => null);
    if (!r.ok) { if (relay && j && j.erreur === 'quota') { relay.reste = 0; setTimeout(draw, 0); } else if (relay && j && j.erreur === 'solde' && isFinite(+j.reste)) relay.reste = +j.reste; throw new Error('relais:' + ((j && j.erreur) || r.status) + (j && j.erreur === 'anthropic' && j.statut ? j.statut : '')); }
    // Réponse vide ou illisible (page d'erreur d'un serveur intermédiaire…) : ce n'est pas la photo qui est en cause, on le dit
    if (!j || !Array.isArray(j.content)) throw new Error('relais:vide');
    return j;
  }
  // Modèle choisi : Rapide (Haiku, par défaut) ou Précis (Sonnet, environ 20 fois plus cher, lit mieux les cartes difficiles)
  // Expert (Opus, environ 40 fois Haiku) pour les cartes vraiment difficiles.
  const IA_MODEL_K = 'callit.iaModel', iaMod = () => ({ sonnet: 'sonnet', opus: 'opus' })[ls(IA_MODEL_K)] || '';
  // Analyse complète : un seul mode pour tout le monde (choix du 15/12/2026), la lecture qui compte et mesure,
  // toujours avec le même modèle. Le choix Rapide / Précis / Expert ne règle plus que la lecture des cartes du Mode Live.
  const IA_ANALYSE = 'claude-sonnet-5-5'; let enAnalyse = 0;
  const iaModel = () => enAnalyse ? IA_ANALYSE : iaFree() ? 'claude-haiku-5-5' : ({ sonnet: 'claude-sonnet-5-5', opus: relayOn() ? 'claude-sonnet-5-5' : 'claude-opus-5-5' })[iaMod()] || 'claude-haiku-5-5';
  const iaEffort = () => 'medium'; // effort normal partout (choix du 26/11) : l'IA prend le temps de bien regarder
  function iaFlagFromUrl() { const q = location.hash.split('?')[1] || ''; const v = new URLSearchParams(q).get('ia'); if (v === '1') ls(IA_FLAG, '1'); else if (v === '0') { ls(IA_FLAG, null); ls(IA_KEY, null); } }
  // Clé IA enregistrée et écran du live connecté : « Lire la carte » devient le bouton principal (vert), un seul vert à l'écran
  // Libellé du bouton de pré-gradation : on guide recto puis verso
  function pgLabel() { const PF = st.pgFaces && st.pgFaces.key === st.key ? st.pgFaces : null; return PF && PF.recto && !PF.verso ? 'Pré-gradation : l’arrière' : PF && PF.verso && !PF.recto ? 'Pré-gradation : l’avant' : 'Pré-gradation'; }
  function iaMain() { return iaOn() && !!iaAuth() && !!scr && canScreen(); }
  const iaMods = () => iaFree() ? '' : `<span class="lv-iamod" role="group" aria-label="${esc(tr('Qualité de lecture'))}">${[['', 'Rapide'], ['sonnet', 'Précis'], ...(relayOn() ? [] : [['opus', 'Expert']])].map(([k, l]) => `<button type="button" class="chip${(relayOn() && iaMod() === 'opus' ? 'sonnet' : iaMod()) === k ? ' on' : ''}" data-lv="iamod" data-v="${k}" aria-pressed="${iaMod() === k}">${esc(tr(l))}</button>`).join('')}</span>`;
  function iaRow() {
    if (!iaOn()) return '';
    // Mode « Scanner » : seulement les réglages, ouverts par la roue
    if (iaMain()) return st.iaSet ? `<div class="lv-iaset">${iaFree() ? '' : `<div class="lv-iasetrow"><span class="small">Lecture</span>${iaMods()}</div>`}<div class="lv-iasetrow"><button type="button" class="btn small" data-lv="grab">Lecture simple (gratuite)</button><button type="button" class="btn small" data-lv="zone">${bi(L.zone, 'Choisir la zone (lecture simple)', 'Zone (lecture simple)')}</button>${iaKey() ? '<button type="button" class="linkbtn" data-lv="iaclear">Effacer ma clé</button>' : ''}</div>${relayOn() ? `<div class="small">${esc(relayNote())}</div>` : ''}</div>` : '';
    if (!iaAuth()) return `<form class="lv-ia" data-lv-form="ia" autocomplete="off"><input id="lviakey" type="password" autocomplete="off" placeholder="Ma clé API Anthropic (test)" aria-label="Clé API Anthropic, gardée sur cet appareil"><button type="button" class="btn small" data-lv="iasave">Garder</button></form>`;
    return `<div class="lv-ia">${st.shot || scr ? `<button type="button" class="btn small${iaMain() ? ' primary' : ''}" data-lv="ia">✦ Lire la carte</button>${sealedMode() ? '' : `<button type="button" class="btn small" data-lv="ialot">${bi(st.lot, '✦ Lot', '✦ Ajouter au lot')}</button>`}${st.key && !sealedMode() && !st.lot ? `<button type="button" class="btn small" data-lv="iapg">${st.pgFaces && st.pgFaces.key === st.key && (st.pgFaces.recto || st.pgFaces.verso) ? '✦ ' + tr(pgLabel()) : '✦ Pré-gradation'}</button>` : ''}` : ''}${iaMods()}${iaKey() ? '<button type="button" class="linkbtn" data-lv="iaclear">Effacer ma clé</button>' : ''}${relayOn() ? `<span class="small">${esc(relayNote())}</span>` : ''}</div>`;
  }
  let sdkLoading = null;
  function loadSdk() {
    if (window.AnthropicSDK) return Promise.resolve(window.AnthropicSDK);
    return sdkLoading || (sdkLoading = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'vendor/anthropic/anthropic.min.js'; sc.onload = () => ok(window.AnthropicSDK); sc.onerror = () => { sdkLoading = null; ko(new Error('sdk')); }; document.head.appendChild(sc); }));
  }
  // Image en couleur de la zone lue (l'IA voit mieux en couleur), au plus 1568 px de côté
  // Comparer en grand : la carte du live à côté des versions possibles, on touche la bonne
  function cmpHtml(c) {
    const SC = st.cmpScore || {}, top = Object.keys(SC).sort((a, b) => SC[b] - SC[a])[0];
    const vers = [c.key, ...st.alts].map(k => BYKEY.get(k)).filter(Boolean).slice(0, 9).sort((a, b) => (SC[b.key] ?? -1) - (SC[a.key] ?? -1));
    return `<div class="lv-block lv-cmp${st.cmpBig ? ' big' : ''}">
      <div class="lv-cmphead"><b>${esc(tr('Comparer les versions'))}</b><span class="row" style="gap:12px"><button type="button" class="linkbtn" data-lv="cmpbig">${bi(st.cmpBig, esc(tr('Plus grand')), esc(tr('Plus petit')))}</button><button type="button" class="linkbtn" data-lv="cmpclose">${esc(tr('Fermer'))}</button></span></div>
      <div class="lv-cmpgrid">
        ${st.cmpImg ? `<figure class="lv-cmplive"><img src="${st.cmpImg}" alt="${esc(tr('Carte du live'))}"><figcaption>${esc(tr('Carte du live'))}</figcaption></figure>` : ''}
        ${vers.map(x => `<button type="button" class="lv-cmpc${x.key === c.key ? ' on' : ''}" data-lv="pick" data-v="${esc(x.key)}" aria-pressed="${x.key === c.key}">${cimg(x, { big: true, eager: true })}<span class="lv-cmpt"><b>${esc(cardName(x))}</b><span>${esc(setName(x.set))}</span><span class="num">${esc(numLabel(x))}</span>${SC[x.key] != null ? `<em class="lv-cmpsc${x.key === top ? ' top' : ''}">${esc(x.key === top ? F('Plus proche · {0} %', SC[x.key]) : F('Couleurs : {0} %', SC[x.key]))}</em>` : ''}</span></button>`).join('')}
      </div><div class="small">${esc(tr(st.cmpScore ? 'Classées de la plus proche à la moins proche, d’après les couleurs de la carte du live. Touche la bonne version.' : 'Comparaison des couleurs en cours… Touche la version qui correspond à la carte du live.'))}</div></div>`;
  }
  // Carte du live remise droite, aux proportions d'une carte (coins trouvés sur l'appareil, sans IA)
  async function liveCardImg(url) {
    const R = window.CallItRedresse, im = await loadImg(url); if (!R) return url;
    try { const c = await R.aPlat(im, { large: 900 }); return c ? c.url : url; } catch (e) { return url; }
  }
  // Empreinte de couleurs : la carte découpée en 8 × 11 cases, couleur moyenne de chaque case, centrée et réduite
  // par canal (une lumière de live plus chaude ou plus sombre ne compte pas, seules les différences de couleurs comptent).
  function colorSig(img) {
    const GW = 8, GH = 11, cv = document.createElement('canvas'); cv.width = GW; cv.height = GH;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, GW, GH);
    const d = g.getImageData(0, 0, GW, GH).data, out = [];
    for (let ch = 0; ch < 3; ch++) { const v = []; for (let i = 0; i < GW * GH; i++) v.push(d[i * 4 + ch]); const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; out.push(...v.map(x => (x - m) / sd)); }
    return out;
  }
  async function cmpRank() {
    const c = card(); if (!c || !st.cmpImg) return;
    const key0 = c.key;
    if (typeof imagesPretes === 'function') await imagesPretes(); // Magic : adresses des images arrivées
    try {
      const straight = await liveCardImg(st.cmpImg); st.cmpImg = straight;
      const a = colorSig(await loadImg(straight)), sc = {};
      await Promise.all([c.key, ...st.alts].slice(0, 9).map(async k => { const x = BYKEY.get(k); if (!x) return;
        try { const l = PKM ? imgOrder(x, prefLang(x)).filter(z => z[0] !== '@')[0] : 'x'; if (!l) return;
          const im = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = imgUrl(x, l, 'low'); });
          const b = colorSig(im); let dd = 0; for (let i = 0; i < a.length; i++) dd += Math.abs(a[i] - b[i]); dd /= a.length;
          sc[k] = Math.max(0, Math.min(100, Math.round(100 - dd * 60)));
        } catch (e) {} }));
      if (!st.cmp || !card() || card().key !== key0) return;
      st.cmpScore = sc; draw();
    } catch (e) {}
  }
  // full : tout l'onglet du live, sans la « Zone » (l'IA trouve la carte elle-même ; une zone réglée pour l'OCR coupe souvent la carte)
  function colorShot() {
    const { src } = st.shot, sw = Math.max(8, src.width), sh = Math.max(8, src.height), k = Math.min(2, 1568 / Math.max(sw, sh));
    const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    cv.getContext('2d').drawImage(src, 0, 0, sw, sh, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.85);
  }
  // Consignes de lecture d'une carte. ctx : d'où vient l'image (capture de live ou photo du collectionneur).
  const cardPrompt = ctx => `${ctx === 'photo' ? "Cette image est une photo prise par un collectionneur : elle montre une carte à collectionner (Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon) ou un produit scellé (booster, display, coffret, ETB, tin…), parfois dans une pochette, un toploader ou un classeur." : "Cette image est une capture de l'écran d'un live de vente de cartes à collectionner (Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon) : la vidéo du vendeur montre une carte ou un produit scellé (booster, display, coffret, ETB, tin…), souvent tenu à la main. Regarde la carte ou le produit montré en grand dans la vidéo (pas les petites images autour, ni le texte de l'interface)."} Identifie-le.
S'il y a une 2e image, c'est un ZOOM de la carte, découpé et remis droit par l'appli : lis le nom, le numéro et les petits détails dessus. Si ce zoom ne montre pas la carte principale (découpe ratée), ignore-le.
Où lire : le nom est en haut. Le numéro est en bas, à gauche sur les cartes récentes (ex. « 025/198 », souvent avec le code du set et une lettre de règlement G, H, I… à côté), à droite sur les anciennes (ex. « 4/102 ») ; les promos ont un code comme SWSH020, SVP 045 ou MEP 012.
Réponds avec un objet JSON :
{"type": "carte" | "dos" | "scelle" | "rien" ("dos" si on ne voit que le dos d'une carte), "nom": "nom imprimé en haut de la carte, dans sa langue, sans le symbole δ (« ex », « EX », « GX », « V »… seulement s'ils sont écrits juste après le nom, pas le logo d'un set comme « EX Holon Phantoms »)", "nom_en": "nom anglais de la carte si tu le connais", "numero": "numéro imprimé tel quel, ex. 150/165 ou SWSH020", "code_set": "code du set imprimé s'il est visible, ex. SV2a ou PAL", "langue": "code de langue de la carte, d'après le texte imprimé (pas le nom seul, souvent identique d'une langue à l'autre) : en, fr, de, it, es, pt, ja, ko, zh-tw…", "edition1": true si le tampon « Edition 1 » (1st edition) est visible sur la carte, sinon false, "promo": true si c'est une carte promo (mot PROMO ou étoile noire « Black Star » à la place du symbole du set), sinon false, "set": "nom anglais du set si tu le reconnais : regarde d'abord le petit symbole du set, imprimé juste sous l'illustration à droite (anciennes cartes) ou en bas à gauche près du numéro (cartes récentes) ; sinon le style du cadre et l'illustration. Ex. Base Set, Fossil, Jungle, Dragon Frontiers, Wizards Black Star Promos", "annee": année de sortie probable de cette version de la carte (nombre, d'après le style du cadre et du texte, 0 si tu ne sais pas), "delta": true si le symbole δ (Delta Species) est à côté du nom, sinon false, "reverse": true si c'est une version reverse holo (l'effet brillant est sur le cadre et le fond de la carte, HORS de l'illustration), sinon false, "holo": true si l'illustration elle-même est brillante (holographique), sinon false, "tampon": "texte ou logo d'un tampon imprimé sur l'illustration s'il y en a un (ex. Prerelease, Staff, Pokémon Center, logo d'un événement, W), sinon chaîne vide (pas « Edition 1 », déjà demandé)", "cartes": nombre de cartes différentes bien visibles dans l'image (1 le plus souvent), "produit": "pour un produit scellé : nom anglais du set et type de produit, ex. Obsidian Flames Elite Trainer Box"}
Laisse une chaîne vide pour ce que tu ne lis pas avec certitude. N'invente pas de numéro : mieux vaut un numéro vide qu'un numéro deviné. Un reflet de lumière sur une pochette n'est pas un effet holo.`;
  const IA_PROMPT = cardPrompt('live');
  // Formats de réponse imposés (JSON garanti) : plus de réponse illisible à reprendre.
  const S_ = { type: 'string' }, B_ = { type: 'boolean' }, N_ = { type: 'number' };
  const obj = props => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
  const CARD_SCHEMA = obj({ type: { type: 'string', enum: ['carte', 'dos', 'scelle', 'rien'] }, nom: S_, nom_en: S_, numero: S_, code_set: S_, langue: S_, edition1: B_, promo: B_, set: S_, annee: N_, delta: B_, reverse: B_, holo: B_, tampon: S_, cartes: N_, produit: S_ });
  const LOT_SCHEMA = obj({ cartes: { type: 'array', items: obj({ nom: S_, nom_en: S_, numero: S_, code_set: S_, langue: S_, set: S_, etat: S_, position: S_, cadre: { type: 'array', items: N_ } }) } });
  const VERSION_SCHEMA = obj({ version: N_, sur: B_ });
  // La carte trouvée dans l'image, remise droite et en pleine définition (2e image envoyée à l'IA, comme une loupe).
  // Trouvée sur l'appareil (redresse.js), sans IA. null si la forme trouvée ne ressemble pas à une carte : l'IA lit alors l'image seule.
  async function cardZoom(src) {
    const R = window.CallItRedresse; if (!R || !src) return null;
    try {
      const W = src.naturalWidth || src.videoWidth || src.width, H = src.naturalHeight || src.videoHeight || src.height; if (!W || !H) return null;
      const k = Math.min(1, 2400 / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
      const im = await loadImg(cv.toDataURL('image/jpeg', 0.92));
      const d = await R.carteDe(im, { vite: true }); if (!d.ok) return null; // outil commun (redresse.js)
      const P = d.q.map(([x, y]) => [x * cv.width, y * cv.height]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const w = (len(P[0], P[1]) + len(P[3], P[2])) / 2, h = (len(P[0], P[3]) + len(P[1], P[2])) / 2;
      const ar = w / h, area = w * h / (cv.width * cv.height);
      // Carte debout (63 × 88 mm, Yu-Gi-Oh! 59 × 86) qui occupe une part raisonnable de l'image : sinon la découpe est sans doute ratée
      if (ar < 0.6 || ar > 0.8 || area < 0.03 || area > 0.95 || Math.min(w, h) < 120) return null;
      const out = R.warp(im, d.q, 0.03);
      return typeof out === 'string' ? out : null;
    } catch (e) { return null; }
  }
  const jpegBlock = url => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: url.split(',')[1] } });
  // Image donnée par son adresse : toujours complète (les autres jeux ont des adresses « img/… » sur le site)
  const imgAbs = u => /^https?:/.test(u) ? u : 'https://callitcards.com/' + String(u).replace(/^\.?\//, '');
  const zoomBlocks = z => z ? [{ type: 'text', text: 'Image 2 : zoom sur la carte (découpée et remise droite par l’appli).' }, jpegBlock(z)] : [];
  const S2 = x => typeof x === 'string' ? x.trim() : '';
  // Ce que l'IA a vu en plus du texte (set au symbole, promo, tampon 1re édition) : liveMatch cherche d'abord parmi ces cartes
  const iaSeen = j => ({ set: S2(j.set), promo: j.promo === true, edition1: j.edition1 === true });
  // Un appel à Claude avec l'image de la zone lue ; renvoie le JSON de la réponse
  let fmtOff = false; // l'API a refusé un format imposé une fois : on n'en envoie plus de toute la session
  async function askClaude(key, prompt, maxTokens, dataUrl, extra, schema, avant) {
    const data = (dataUrl || colorShot()).split(',')[1];
    const body = fmt => ({
      model: iaModel(), max_tokens: maxTokens * 4, output_config: Object.assign({ effort: iaEffort() }, fmt ? { format: { type: 'json_schema', schema } } : {}),
      messages: [{ role: 'user', content: [...(avant ? [{ type: 'text', text: avant }] : []), { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, ...(extra || []), { type: 'text', text: prompt }] }],
    });
    let res;
    const useFmt = !!schema && !fmtOff;
    try { res = await iaCall(key, body(useFmt)); }
    catch (e) {
      // Format refusé (requête invalide) : on refait la même demande sans format, la réponse reste du JSON demandé par les consignes
      const A = window.AnthropicSDK || {};
      if (!useFmt || !((A.BadRequestError && e instanceof A.BadRequestError) || (e && e.message === 'relais:anthropic400'))) throw e;
      fmtOff = true; res = await iaCall(key, body(false));
    }
    if (res.stop_reason === 'refusal') throw new Error('refus');
    return jsonOf(res.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  }
  /* L'objet JSON de la réponse. Le 28/11/2026, Sonnet 5.5 cassait souvent l'Analyse complète : une accolade de trop à la fin
     (« …}}}} »), ou l'objet refermé trop tôt puis un champ de plus (« …"de":{…}}},"caches":[…]} », car la consigne demandait
     d'« ajouter » ce champ après le modèle de réponse). La lecture échouait et l'écran affichait « L'IA n'a pas pu lire cette
     image », sur les deux faces. 1. Le texte de la 1re à la dernière accolade (comme avant) ; 2. sinon on relit l'objet en
     sautant les chaînes : une accolade qui le refermerait alors qu'un autre champ suit (« },"cle": ») est en trop, on l'enlève ;
     ce qui suit la vraie fin (accolades en trop, texte, ```) est ignoré. Une réponse coupée reste une erreur. */
  function jsonOf(txt) {
    const a = txt.indexOf('{'); if (a < 0) return {};
    try { return JSON.parse(txt.slice(a, txt.lastIndexOf('}') + 1)); } catch (e) { /* on répare ci-dessous */ }
    let out = '', d = 0, inS = false, esc = false;
    for (let i = a; i < txt.length; i++) {
      const ch = txt[i];
      if (inS) { out += ch; if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inS = false; continue; }
      if (ch === '"') { inS = true; out += ch; continue; }
      if (ch === '{' || ch === '[') { d++; out += ch; continue; }
      if (ch === '}' || ch === ']') {
        if (d === 1) {
          const k = txt.slice(i + 1).match(/^[\s}\]]*,\s*"(?:[^"\\]|\\.)*"\s*:/);
          if (k) { i += 1 + k[0].lastIndexOf(','); out += ','; continue; } // refermé trop tôt : l'objet continue après la virgule
          return JSON.parse(out + ch);
        }
        d--; out += ch; continue;
      }
      out += ch;
    }
    throw new Error('json');
  }
  function iaError(e) {
    const A = window.AnthropicSDK || {};
    return A.AuthenticationError && e instanceof A.AuthenticationError ? (relayOn() ? 'Analyse interrompue : relance-la.' : 'L’analyse est indisponible pour le moment. Réessaie plus tard.')
      : A.PermissionDeniedError && e instanceof A.PermissionDeniedError ? 'Cette clé n’a pas accès à ce modèle.'
      : A.RateLimitError && e instanceof A.RateLimitError ? 'Trop de demandes ou limite de dépense atteinte : réessaie dans un moment.'
      : A.APIConnectionError && e instanceof A.APIConnectionError ? 'Pas de connexion avec Anthropic.'
      : e && e.message === 'relais:quota' && relay && relay.credits ? 'Tes crédits sont tous utilisés : ils reviennent le 1er du mois.'
      // Il reste des crédits, mais pas assez pour cette lecture (le mode Précis coûte plus cher, une lecture de plus de 5 photos aussi)
      : e && e.message === 'relais:solde' ? (iaModel() === 'claude-sonnet-5-5' ? 'Pas assez de crédits pour une lecture en mode Précis : passe en Rapide.' : 'Pas assez de crédits pour cette lecture : ils reviennent le 1er du mois.')
      : e && e.message === 'relais:ticket' ? 'Analyse interrompue : relance-la.'
      : e && e.message === 'relais:quota' ? (relay && relay.offre === 'gratuit' ? 'Tes lectures du mois sont toutes utilisées. Tape le nom de la carte juste au-dessus.' : 'Tu as utilisé toutes tes lectures offertes. Merci d’avoir testé !')
      : e && e.message === 'relais:jour' ? 'Limite de lectures du jour atteinte : reviens demain.'
      : e && (e.message === 'relais:connexion' || e.message === 'relais:401') ? 'Reconnecte-toi à ton compte, puis réessaie.'
      : e && e.message === 'relais:pas_testeur' ? 'La lecture offerte n’est pas disponible pour le moment.'
      : e && e.message === 'relais:reseau' ? 'Pas de connexion avec CallIt!.'
      : e && /^relais:(anthropic40[13]|pas_de_cle)$/.test(e.message) ? 'L’analyse est indisponible pour le moment. Réessaie plus tard.'
      : e && /^relais:/.test(e.message) ? 'Pas de réponse pour le moment : réessaie dans un instant.'
      : e && e.message === 'refus' ? 'Cette image n’a pas pu être analysée : essaie avec une autre.'
      : e && e.message === 'sdk' ? 'La lecture n’a pas pu démarrer : vérifie ta connexion, puis réessaie.'
      : 'Cette image n’a pas pu être lue : réessaie.';
  }
  /* ---------- Lot : plusieurs cartes sur une même image (annonce, live, photo d'un tas) ---------- */
  const LOT_PROMPT = `Cette image montre une ou plusieurs cartes à collectionner (Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon), par exemple un lot vendu en live ou en annonce. Liste chaque carte visible, une entrée par carte (si la même carte apparaît 3 fois, mets 3 entrées).
Réponds uniquement avec un objet JSON, sans texte autour :
{"cartes": [{"nom": "nom imprimé, dans sa langue", "nom_en": "nom anglais si tu le connais", "numero": "numéro imprimé tel quel, ex. 18/132", "code_set": "code du set s'il est visible", "langue": "en, fr, de, it, es, pt, ja, ko…", "set": "nom anglais du set si tu le reconnais", "etat": "état apparent si on le voit assez bien : NM, EX, GD, LP, PL ou PO ; vide sinon", "position": "où est la carte dans l'image, ex. « 2e en partant de la gauche, rangée du haut »", "cadre": [gauche, haut, droite, bas] (le rectangle de la carte dans l'image, en fractions de 0 à 1 de la largeur et de la hauteur)}]}
Laisse une chaîne vide pour ce que tu ne lis pas avec certitude. N'invente pas de numéro. 40 cartes au plus.`;
  let lotId = 0;
  function lotItem(m, lg, label) {
    const r = m.results || [], c = r[0];
    return { id: ++lotId, key: c ? c.key : null, alts: r.slice(0, 8).map(x => x.key), cands: r.slice(0, 16).map(x => x.key), lang: c && lg && lvLangs(c).includes(lg) ? lg : null, cond: L.cond || 'NM', label };
  }
  // Pour l'IA : image FRAÎCHE de l'écran partagé à chaque clic (sinon l'IA relirait la capture précédente).
  // Sans écran partagé (photo, capture importée), on garde la dernière image.
  async function freshShot() {
    if (!scr) return !!st.shot;
    const f = await frame(); if (!f) return !!st.shot;
    st.shot = { src: f, zone: L.zone };
    try { const pv = document.createElement('canvas'), pk = Math.min(1, 480 / f.width); pv.width = Math.round(f.width * pk); pv.height = Math.round(f.height * pk); pv.getContext('2d').drawImage(f, 0, 0, pv.width, pv.height); st.scan = Object.assign({}, st.scan, { preview: pv.toDataURL('image/jpeg', 0.7) }); } catch (e) {}
    return true;
  }
  async function aiLot() {
    const key = iaAuth(); if (!key || !(await freshShot())) return;
    const preview = st.scan && st.scan.preview;
    st.scan = { status: 'ia', preview }; draw();
    try {
      const shotUrl = colorShot();
      const j = await askClaude(key, LOT_PROMPT, 4096, shotUrl, null, LOT_SCHEMA);
      const list = Array.isArray(j.cartes) ? j.cartes.slice(0, 40) : [];
      if (!list.length) { st.scan = { status: 'rien', preview, via: 'ia' }; draw(); return; }
      const items = list.map(x => Object.assign(lotItem(liveMatch([S2(x.nom), S2(x.nom_en), S2(x.numero), S2(x.code_set), S2(x.set)].join('\n'), iaSeen(x)), S2(x.langue).toLowerCase(), [S2(x.nom) || S2(x.nom_en), S2(x.numero)].filter(Boolean).join(' ')), CONDS.some(c => c[0] === S2(x.etat).toUpperCase()) ? { cond: S2(x.etat).toUpperCase(), iaCond: true } : {}, { pos: S2(x.position), nonum: !S2(x.numero), img: shotUrl, box: lotBox(x.cadre) }));
      if (st.lot) {
        // Lot déjà ouvert : on n'ajoute que les cartes nouvelles (le vendeur ajoute ses cartes au fur et à mesure).
        // Même carte vue plusieurs fois : on n'en ajoute que ce qui dépasse ce que le lot contient déjà.
        const idOf = it => it.key || 'x:' + norm(it.label || ''), have = new Map();
        st.lot.items.forEach(it => have.set(idOf(it), (have.get(idOf(it)) || 0) + 1));
        const seen = new Map(), added = [];
        items.forEach(it => { const k = idOf(it), nb = (seen.get(k) || 0) + 1; seen.set(k, nb); if (nb > (have.get(k) || 0)) added.push(it); });
        st.lot.items.push(...added);
        toast(added.length ? F(added.length > 1 ? '{0} cartes ajoutées au lot' : '{0} carte ajoutée au lot', added.length) : tr('Rien de nouveau dans le lot'));
      } else { st.lot = { items }; st.lotCmp = null; }
      st.key = null; st.results = []; st.livePrice = ''; st.q = '';
      st.scan = { status: 'lot', preview, via: 'ia' }; draw();
      lotVersions(key, items);
    } catch (e) { st.scan = { status: 'erreur', text: iaError(e), preview }; draw(); }
  }
  // Rectangle de la carte dans l'image du lot (donné par l'IA), en fractions ; null s'il n'a pas de sens
  function lotBox(b) {
    if (!Array.isArray(b) || b.length !== 4) return null;
    let [x1, y1, x2, y2] = b.map(Number); if (![x1, y1, x2, y2].every(isFinite)) return null;
    if (Math.max(x1, y1, x2, y2) > 1.5) return null; // pas en fractions : on n'essaie pas de deviner
    if (x2 < x1) [x1, x2] = [x2, x1]; if (y2 < y1) [y1, y2] = [y2, y1];
    return x2 - x1 > 0.02 && y2 - y1 > 0.02 ? { x1: Math.max(0, x1), y1: Math.max(0, y1), x2: Math.min(1, x2), y2: Math.min(1, y2) } : null;
  }
  // La carte du lot découpée dans l'image (avec un peu de marge, la position donnée par l'IA est approximative)
  async function lotCrop(it) {
    if (!it.img) return null; if (!it.box) return it.img;
    const im = await loadImg(it.img), W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, b = it.box;
    const mx = (b.x2 - b.x1) * 0.12, my = (b.y2 - b.y1) * 0.08;
    const x = Math.max(0, b.x1 - mx) * W, y = Math.max(0, b.y1 - my) * H, w = Math.min(1, b.x2 + mx) * W - x, h = Math.min(1, b.y2 + my) * H - y;
    const k = Math.min(3, 900 / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, w, h, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.9);
  }
  // Agrandir une carte du lot : la carte du live en grand, à côté des versions possibles ; on touche la bonne
  function lotCmpHtml() {
    const i = st.lotCmp, it = st.lot && st.lot.items[i]; if (!it) return '';
    const vers = [...new Set([it.key, ...(it.cands || []), ...(it.alts || [])].filter(Boolean))].map(k => BYKEY.get(k)).filter(Boolean).slice(0, 12);
    return `<div class="lv-block lv-cmp${st.cmpBig ? ' big' : ''}" id="lvlotcmp">
      <div class="lv-cmphead"><b>${esc(it.label || tr('Carte du lot'))}</b><span class="row" style="gap:12px"><button type="button" class="linkbtn" data-lv="cmpbig">${bi(st.cmpBig, esc(tr('Plus grand')), esc(tr('Plus petit')))}</button><button type="button" class="linkbtn" data-lv="lotcmpclose">${esc(tr('Fermer'))}</button></span></div>
      <div class="lv-cmpgrid">
        ${it.crop ? `<figure class="lv-cmplive"><img src="${it.crop}" alt="${esc(tr('Carte du live'))}"><figcaption>${esc(tr('Carte du live'))}</figcaption></figure>` : ''}
        ${vers.map(x => `<button type="button" class="lv-cmpc${x.key === it.key ? ' on' : ''}" data-lv="lotpick" data-v="${esc(x.key)}" aria-pressed="${x.key === it.key}">${cimg(x, { big: true, eager: true })}<span class="lv-cmpt"><b>${esc(cardName(x))}</b><span>${esc(setName(x.set))}</span><span class="num">${esc(numLabel(x))}</span></span></button>`).join('')}
      </div><div class="small">${esc(tr(it.box ? 'Touche la version qui correspond à la carte du live.' : 'L’image est montrée en entier. Touche la version qui correspond.'))}</div></div>`;
  }
  // Nom lu mais pas le numéro : comme pour une carte seule, l'IA compare la carte du lot (désignée par sa position)
  // aux images officielles des versions possibles, et on garde celle qu'elle désigne.
  async function lotVersions(key, items) {
    const todo = items.filter(it => it.key && it.nonum && it.cands && it.cands.length > 1).slice(0, 8);
    if (!todo.length) return;
    if (typeof imagesPretes === 'function') await imagesPretes(); // Magic : adresses des images arrivées
    const url = colorShot();
    todo.forEach(it => { it.cmp = true; }); draw();
    await Promise.all(todo.map(async it => {
      try {
        const cands = it.cands.map(k => BYKEY.get(k)).filter(Boolean).map(c => { try { const l = PKM ? imgOrder(c, prefLang(c)).filter(x => x[0] !== '@')[0] : 'x'; return l ? { c, url: imgUrl(c, l, 'low') } : null; } catch (e) { return null; } }).filter(Boolean);
        if (cands.length < 2) return;
        const extra = []; cands.forEach((x, i) => extra.push({ type: 'text', text: `Version ${i + 1} :` }, { type: 'image', source: { type: 'url', url: imgAbs(x.url) } }));
        const j = await askClaude(key, `La première image montre un lot de cartes. Regarde seulement la carte « ${it.label}»${it.pos ? ` (${it.pos})` : ''}. Les images suivantes sont les versions officielles possibles de cette carte, numérotées. Compare l'illustration, le cadre, la couleur, le symbole et le texte, et dis laquelle est dans le lot.
Réponds uniquement avec un objet JSON : {"version": numéro de la version (0 si aucune ne correspond ou si tu hésites vraiment), "sur": true ou false}`, 300, url, extra, VERSION_SCHEMA);
        const n = parseInt(j.version, 10), hit = n >= 1 && n <= cands.length ? cands[n - 1].c : null;
        if (hit && st.lot && st.lot.items.includes(it) && !it.touched) {
          it.key = hit.key; it.unsure = j.sur === false;
          it.alts = [hit.key, ...cands.map(x => x.c.key).filter(k => k !== hit.key)].slice(0, 8);
          if (it.lang && !(hit.langs && hit.langs.includes(it.lang))) it.lang = null;
        }
      } catch (e) {} finally { it.cmp = false; }
    }));
    if (st.lot) draw();
  }
  // Cote d'une carte du lot avec SON état et SA langue (non gradée)
  function estFor(c, it) {
    const sv = [L.cond, L.graded, L.reverse, st.lang];
    L.cond = it.cond; L.graded = false; L.reverse = false; st.lang = it.lang;
    try { return estimate(c); } finally { [L.cond, L.graded, L.reverse, st.lang] = sv; }
  }
  function lotBody() {
    const items = st.lot.items; let total = 0, n = 0;
    const rows = items.map((it, i) => {
      const c = it.key && BYKEY.get(it.key);
      if (!c) return `<div class="line lv-lotrow"><span class="thumb">?</span><span class="mid"><b>Non reconnue</b><span>${esc(it.label || '')}</span><span class="row" style="gap:10px;margin-top:4px"><button type="button" class="linkbtn" data-lv="lotfind" data-v="${i}">Chercher</button><button type="button" class="linkbtn" data-lv="lotdel" data-v="${i}">Retirer</button></span></span></div>`;
      const e = estFor(c, it); if (e) { total += e.mid; n++; }
      // Toujours les autres versions du même nom dans le menu (Draco EX Dragon reconnu seul : pas de menu, 14/12/2026)
      const vers = [...new Set([it.key, ...withSameName(it.key, it.alts || [], 12)])].map(k => BYKEY.get(k)).filter(Boolean);
      const sel = (name, opts) => `<select data-lvsel="${name}" data-i="${i}" aria-label="${name === 'ver' ? 'Version' : name === 'cond' ? 'État' : 'Langue'}">${opts}</select>`;
      const zb = it.img ? `<button type="button" class="linkbtn" data-lv="lotcmp" data-v="${i}">${esc(tr('Agrandir et comparer'))}</button>` : '';
      return `<div class="line lv-lotrow${st.lotCmp === i ? ' on' : ''}"><span class="thumb">${it.img ? `<button type="button" class="lv-lotzoom" data-lv="lotcmp" data-v="${i}" aria-label="${esc(tr('Agrandir et comparer'))}">${cimg(c)}</button>` : cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span>${it.cmp ? `<span class="lv-lotnote">${esc(tr('Comparaison des versions…'))}</span>` : it.unsure ? `<span class="lv-lotnote">${esc(tr('Version à vérifier'))}</span>` : ''}
        <span class="lv-lotsel">${vers.length > 1 ? sel('ver', vers.map(x => `<option value="${esc(x.key)}"${x.key === it.key ? ' selected' : ''}>${esc(cardName(x))} · ${esc(setName(x.set))} ${esc(numCode(x))}</option>`).join('')) : ''}
        ${sel('cond', CONDS.map(([k]) => `<option value="${k}"${k === it.cond ? ' selected' : ''}>${k}${k === it.cond && it.iaCond ? ' ?' : ''}</option>`).join(''))}
        ${lvLangs(c).length > 1 ? sel('lang', `<option value="">${esc(tr('Toutes'))}</option>` + lvLangs(c).map(l => `<option value="${l}"${l === it.lang ? ' selected' : ''}>${esc((LANG[l] || { short: l }).short)}</option>`).join('')) : ''}
        <button type="button" class="linkbtn" data-lv="lotoffres" data-v="${i}" aria-label="${esc(F('Voir les offres de {0} sur eBay ou Cardmarket', cardName(c)))}">${esc(tr('Offres'))} ↗</button>${zb}<button type="button" class="linkbtn" data-lv="lotdel" data-v="${i}">Retirer</button></span></span>
        <span class="px"><b class="num">${e ? eurC(e.mid) : '—'}</b></span></div>`;
    }).join('');
    return `<div class="lv-block" style="margin-top:10px"><div class="row" style="justify-content:space-between;align-items:center"><b>${esc(F(items.length > 1 ? 'Lot · {0} cartes' : 'Lot · {0} carte', items.length))}</b><button type="button" class="linkbtn" data-lv="lotclose">Fermer le lot</button></div>
      <div class="small" style="margin-top:4px">Corrige une carte (version, état, langue) ou retire-la. Un état marqué « ? » vient de la photo : vérifie-le. Pour en ajouter une, tape son nom au-dessus, ou touche « Ajouter au lot » quand le vendeur montre de nouvelles cartes : seules les nouvelles s’ajoutent.</div></div>
      ${st.lotCmp != null ? lotCmpHtml() : ''}<div class="lv-list">${rows}</div>
      <div class="lv-block"><div class="lv-price"><div class="lv-big num">${n ? eur(total) : '—'}</div><div class="small">${esc(n < items.length ? F(items.length - n > 1 ? 'Total du lot ({0} cartes sans cote) · estimation selon l’état et la langue de chaque carte' : 'Total du lot ({0} carte sans cote) · estimation selon l’état et la langue de chaque carte', items.length - n) : tr('Total du lot · estimation selon l’état et la langue de chaque carte'))}</div></div></div>
      ${n ? liveBlock(total, false) : ''}`;
  }
  /* ---------- Pré-gradation (estimation, PAS une note officielle) ---------- */
  // Langue des constats écrits par l'IA : celle de l'appli (les mots-clés du JSON restent en français)
  const IA_LANG = { fr: 'français', en: 'anglais', de: 'allemand', es: 'espagnol', it: 'italien' }[UI] || 'français';
  const IA_WRITE = `Écris les constats et les défauts en ${IA_LANG}, mais garde "faible", "moyenne" ou "bonne" tels quels pour la fiabilité.`;
  /* Règles communes à l'Analyse complète (BORDS_PROMPT) et à la pré-gradation du Mode Live (PG_PROMPT) :
     même méthode, mêmes niveaux, même grille PSA, puis même plafond (psaPlafond). */
  const PSA_METHODE = `Méthode, dans cet ordre, sans rien sauter : regarde les 4 coins UN PAR UN (haut gauche, haut droit, bas droit, bas gauche), puis les 4 bords un par un, puis l'holo ou l'illustration, puis la zone de texte. Les images suivantes, si elles sont jointes, sont des gros plans des 4 coins de la même carte : sers-t'en.`;
  const PSA_DOUTE = `Dans le doute pour une tache, un coin ou un bord (saleté ou tache ? ombre ou blanchiment ?), compte-le comme un défaut et dis « à vérifier » dans son constat : ne l'ignore jamais. Pour un pli ou une rayure que la photo ne permet pas de trancher, suis leur règle : « à vérifier » avec sa place, sans baisser la note.`;
  // Foils texturés (29/11/2026, Mew RGB du 30e anniversaire) : leurs stries gravées passaient pour des rayures et une marque pour un pli
  const PSA_TEXTURE = `Foils texturés : beaucoup de cartes récentes (illustrations rares spéciales, full art, cartes or, RGB, gravées ou « etched », holo cosmos, reverse) ont une surface en relief couverte de fines lignes, stries, rayons, hachures ou motifs réguliers, qui suivent le dessin ou couvrent toute la carte. C'est l'impression normale de la carte, pas une rayure ni un pli : ne la mets ni dans "defauts" ni dans "zones", et ne baisse aucune note pour elle. Sur ces cartes, un défaut doit casser la texture : un trait isolé qui la traverse dans une autre direction, une ligne qui coupe aussi la bordure ou les lettres, un creux ou une bosse qui déforme le reflet.`;
  const PSA_CHAMPS = `"plis_recherche": "une phrase : ce que montre la recherche des plis dans la zone de texte, l'illustration et les coins (ligne courbe qui traverse les lettres, reflet cassé…)", "plis": "aucun" | "doute" | "leger" | "net" | "plusieurs", "taches": "aucune" | "legere" | "nette", "coins_niveau": "parfaits" | "tres_leger" | "leger" | "debut_arrondi" | "leg_arrondis" | "arrondis" | "tres_abimes", "bords_niveau": "parfaits" | "points" | "encoches" | "eclats" | "usure_nette", "surface_recherche": "une phrase : les traits fins, lignes claires ou marques vus sur l'holo, l'illustration (ciel, fonds unis) et la zone de texte, avec leur place, même légers ou à vérifier ; « rien » si tu n'en vois pas", "surface_niveau": "parfaite" | "usure_legere" | "une_rayure" | "rayures" | "eraflures"`;
  const PSA_REGLES = `Grille PSA à suivre pour la note PSA : aucun pli jusqu'au PSA 5 ; pli léger = PSA 4 au plus ; pli net = 3 ; plusieurs plis = 2. Tache au recto = PSA 3 au plus (au verso, seule une légère tache de cire reste compatible avec 7 à 9). Coins : très léger effilochage sur 1 ou 2 coins = 8 ; léger = 7 ; début d'arrondi = 5 ; légèrement arrondis = 4 ; arrondis = 3. Surface : usure visible de près = 7 ; une rayure très légère = 6 ; plusieurs rayures légères = 5 ; éraflures = 4. Bords : très légères encoches = 6 ; petits éclats = 5 ; usure nette = 3. Coins et bords abîmés en même temps sur la même face (coins au plus 5 et bords au plus 5) : un cran de moins.`;
  const PG_PROMPT = `Cette image montre une carte à collectionner. Fais une PRÉ-ÉVALUATION de son état, comme un collectionneur expérimenté avant un envoi en gradation (PSA). Regarde le centrage (bordures gauche/droite et haut/bas), les coins, les bords et la surface (rayures, plis, taches, reflets anormaux).
Le vendeur tient souvent la carte avec les doigts, parfois en plein milieu : un doigt ou une main qui cache une partie de la carte n'est PAS un défaut. Ignore-le, juge seulement ce qui est visible, et prolonge les bords et les lignes du cadre par la pensée sous le doigt. Si un coin ou un bord est caché, dis-le dans son constat (« caché par un doigt ») et baisse un peu la fiabilité.
${PSA_METHODE}
${PSA_DOUTE}
Réponds uniquement avec un objet JSON, sans texte autour :
{${PSA_CHAMPS}, "visible": true ou false (false si l'image est trop floue, trop petite ou si la carte sort de l'image ; une carte tenue avec des doigts reste visible), "face": "recto" ou "verso" (verso = le dos de la carte), "centrage": "estimation gauche/droite, ex. 55/45", "centrage_hb": "estimation haut/bas", "coins": "court constat", "bords": "court constat", "surface": "court constat", "niveaux": {"coins": "bon" | "moyen" | "abime", "bords": "bon" | "moyen" | "abime", "surface": "bon" | "moyen" | "abime"}, "defauts": ["liste courte des défauts DE LA CARTE vus (pli, coin abîmé, rayure…), vide s'il n'y en a pas"], "psa_min": nombre, "psa_max": nombre, "fiabilite": "faible" | "moyenne" | "bonne", "holo_bleed": true seulement si tu vois nettement le motif holographique déborder hors du cadre de l'illustration (sur la bordure jaune, le texte ou le bas de la carte), sinon false}
Le holo bleed est une erreur d'impression, pas un défaut d'état : ne baisse pas la note pour lui et ne le mets pas dans "defauts". Un simple reflet de lumière n'est pas un holo bleed.
Sois prudent : une photo ou une capture de live cache beaucoup de défauts, donc reste large et mets "faible" si tu n'es pas sûr. La qualité de l'image (flou, reflets du plastique, compression, étui) n'est JAMAIS un défaut de la carte : n'en parle pas dans "defauts", elle se traduit seulement par la fiabilité. Constats en quelques mots (5 au plus).
${PSA_REGLES}
${IA_WRITE}`;
  async function aiPregrade() {
    const key = iaAuth(), c = card(); if (!key || !c || !(await freshShot())) return;
    if (!st.pgFaces || st.pgFaces.key !== c.key) st.pgFaces = { key: c.key };
    st.pregrade = { key: c.key, wait: true }; draw();
    const url = colorShot();
    try {
      // En même temps : l'avis de l'IA, et les 4 coins pour redresser la carte et mesurer le centrage (même outil que le Centrage)
      // Mêmes gros plans des 4 coins que l'Analyse complète (quand la carte est trouvée sur l'image)
      const zs = await cornerZooms(await loadImg(url)).catch(() => null);
      const extra = zs ? zs.flatMap((z, i) => [{ type: 'text', text: `Gros plan du coin ${['haut gauche', 'haut droit', 'bas droit', 'bas gauche'][i]} :` }, jpegBlock(z)]) : [];
      const [j, m] = await Promise.all([askClaude(key, PG_PROMPT, 3072, url, extra), straightMeasure(url, c)]);
      const n = x => { const v = parseFloat(x); return isNaN(v) ? null : Math.max(1, Math.min(10, v)); };
      // Recto ou verso : le vendeur montre souvent les deux. Chaque face garde son résultat ; on peut corriger le sens.
      const side = (m && m.face) || (j.face === 'verso' ? 'verso' : 'recto');
      // Même plafond que l'Analyse complète (grille PSA : la note du pire défaut), toujours une fourchette
      j.psa = [n(j.psa_min), n(j.psa_max)]; if (j.psa[0] == null || j.psa[1] == null) delete j.psa; psaPlafond(j, side);
      const r = Object.assign({ key: c.key, j, lo: j.psa ? j.psa[0] : null, hi: j.psa ? j.psa[1] : null, url }, m || {});
      setSide(r, side); st.pgFaces[side] = r; st.pregrade = r;
    } catch (e) { st.pregrade = { key: c.key, err: iaError(e) }; }
    draw();
  }
  // Seuils PSA du centrage : plus larges au verso (75/25 pour un 10, 90/10 ensuite)
  function setSide(r, side) { r.side = side; if (r.worst != null) r.ctrPsa = (PSA_CTR.find(([, f, v]) => r.worst <= (side === 'verso' ? v : f)) || [1])[0]; }
  const loadImg = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
  // Redresse la carte (coins trouvés par l'IA, remise à plat de redresse.js) puis mesure les bordures.
  // Si l'image officielle de la carte est lisible, on connaît la taille exacte de son cadre intérieur : on cherche
  // seulement où ce cadre tombe dans la carte du live (bien plus sûr sur une petite image floue). Sinon : ctrDetect d'app/centrage.js.
  // Renvoie null si un des outils manque ou si la carte n'est pas trouvée : la pré-gradation s'affiche alors sans mesure.
  async function straightMeasure(url, c) {
    try {
      const R = window.CallItRedresse; if (!R || typeof ctrDetect !== 'function' || !window.CallItIA) return null;
      const [co, ref] = await Promise.all([window.CallItIA.coins(url), refFrame(c)]); if (!co || !co.q) return null;
      const MG = 0.06, RT = typeof GAME !== 'undefined' && GAME === 'ygo' ? 86 / 59 : 88 / 63;
      const straight = R.warp(await loadImg(url), co.q, MG), im = await loadImg(straight);
      const ox = MG / (1 + 2 * MG) * 100, oy = MG / (RT + 2 * MG) * 100;
      let L = null, guided = false;
      const rgb = co.face !== 'verso' && typeof finitionCarte === 'function' && (finitionCarte(c) || {}).rgb;
      if (rgb) L = ctrDetect(im, { x: ox, y: oy }, 'rgb'); // Mew RGB : cadre à deux traits, mesuré comme TAG
      else if (ref && co.face !== 'verso') { L = frameFit(im, ref[0], ref[1], [ox, 100 - ox, oy, 100 - oy]); guided = !!L; }
      const worstOf = X => { const h = X && ctrShares(X); return h ? Math.max(h[0], 100 - h[0], h[1], 100 - h[1]) : 999; };
      // Un décentrage au-delà de 80/20 n'arrive presque jamais : c'est le signe d'un trait mal placé. On essaie alors l'autre méthode.
      if (!L || worstOf(L) > 80) { const L2 = ctrDetect(im, { x: ox, y: oy }, 'normal'); if (!L || worstOf(L2) < worstOf(L)) { L = L2; guided = false; } }
      const sh = ctrShares(L); if (!sh) return { straight, face: co.face };
      const lr = Math.round(sh[0]), tb = Math.round(sh[1]), worst = Math.max(lr, 100 - lr, tb, 100 - tb);
      return { straight, L, lr, tb, guided, worst, doubt: worst > 80, face: co.face };
    } catch (e) { return null; }
  }
  // Taille du cadre intérieur de la carte officielle, en part de la carte : [largeur, hauteur]. Gardée en mémoire par carte.
  const refCache = new Map();
  async function refFrame(c) {
    if (!c || typeof imgUrl !== 'function') return null;
    if (typeof imagesPretes === 'function') await imagesPretes(); // Magic : adresses des images arrivées
    if (refCache.has(c.key)) return refCache.get(c.key);
    let out = null;
    const order = PKM ? imgOrder(c, prefLang(c)).filter(l => l[0] !== '@') : ['x']; // jamais l'image d'un autre set
    for (const l of order.slice(0, 3)) {
      try {
        const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = imgUrl(c, l, 'high'); });
        const W = img.naturalWidth, H = img.naturalHeight, m = 0.06, cw = Math.round(W * (1 + 2 * m)), ch = Math.round(H + 2 * m * W);
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
        g.fillStyle = '#2a2b2a'; g.fillRect(0, 0, cw, ch); g.drawImage(img, m * W, m * W);
        const L = ctrDetect(await loadImg(cv.toDataURL('image/jpeg', 0.92)), { x: m / (1 + 2 * m) * 100, y: m * W / ch * 100 });
        if (!ctrShares(L)) continue;
        const fw = (L[2] - L[1]) / (L[3] - L[0]), fh = (L[6] - L[5]) / (L[7] - L[4]);
        if (fw > 0.8 && fw < 0.98 && fh > 0.8 && fh < 0.98) { out = [fw, fh]; break; } // cartes sans cadre (full art…) : pas de guide
      } catch (e) {}
    }
    refCache.set(c.key, out); return out;
  }
  // Cadre de taille connue : on le fait glisser entre les bords de la carte redressée et on garde la position
  // où ses deux côtés tombent le mieux sur des changements de couleur. o = [gauche, droite, haut, bas] de la carte en %.
  function frameFit(img, fw, fh, o) {
    const W = Math.min(900, img.naturalWidth), H = Math.round(img.naturalHeight * W / img.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
    const lum = (x, y) => { const i = (y * W + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
    const col = new Float32Array(W), row = new Float32Array(H);
    for (let y = Math.round(H * 0.3); y < H * 0.7; y++) for (let x = 1; x < W; x++) col[x] += Math.abs(lum(x, y) - lum(x - 1, y));
    for (let x = Math.round(W * 0.3); x < W * 0.7; x++) for (let y = 1; y < H; y++) row[y] += Math.abs(lum(x, y) - lum(x, y - 1));
    const at = (prof, p) => { const a = Math.floor(p), b = Math.min(prof.length - 1, a + 1), t = p - a; return prof[a] * (1 - t) + prof[b] * t; };
    const fit = (prof, a, b, f) => {
      const fp = f * (b - a), free = b - a - fp; let best = -1, bs = null;
      for (let s = 0; s <= free; s += 0.5) { const sc = at(prof, a + s) + at(prof, a + s + fp); if (sc > best) { best = sc; bs = s; } }
      return bs == null ? null : [a + bs, a + bs + fp];
    };
    const h = fit(col, o[0] / 100 * W, o[1] / 100 * W, fw), v = fit(row, o[2] / 100 * H, o[3] / 100 * H, fh);
    if (!h || !v) return null;
    return [o[0], h[0] / W * 100, h[1] / W * 100, o[1], o[2], v[0] / H * 100, v[1] / H * 100, o[3]];
  }
  /* ---------- Bords et surface sur la page Centrage (même test IA, même clé) ---------- */
  // Face examinée : le verso est analysé avec les mêmes critères, plus ce qu'il montre mieux que le recto
  const BORDS_FACE = side => side === 'verso'
    ? `Cette photo est le VERSO (le dos) de la carte : examine-le avec les mêmes critères que le recto. Sur un dos, regarde surtout les points blancs et le blanchiment des bords et des coins (très visibles sur un dos bleu ou foncé), les plis et les bosses vus par l'arrière, les taches (cire, humidité, encre), l'usure et les rayures de la surface, les marques de stylo ou d'autocollant.`
    : `Cette photo est le RECTO (la face) de la carte.`;
  const BORDS_PROMPT = `Cette photo montre une face d'une carte à collectionner, prise avant un envoi en gradation. Tu es un correcteur PSA : juge l'état physique, pas le centrage. Suis ces étapes dans l'ordre.
1. Coins et bords. ${PSA_METHODE}
2. Plis et bosses. Balaye toute la carte bande par bande, texte et illustration compris. Un pli est une ligne, plus claire ou plus sombre, qui traverse les lettres ou le motif sans suivre l'impression, ou un reflet qui se casse. Une bosse est un petit creux rond de quelques mm où le reflet se déforme, avec une ombre en croissant : c'est le défaut le plus raté, cherche-la partout, verso compris. Décris ce que tu vois dans "plis_recherche" AVANT de choisir "plis" ; « leger » ou plus seulement si la ligne se voit bien. Une bosse sans ligne va en surface, au moins « usure_legere ». Si tu ne peux pas trancher (marque très faible, reflet de la pochette, foil texturé) : « doute », la note ne baisse pas, écris « pli possible, à vérifier » et sa place.
3. Rayures. Balaye l'holo et l'illustration (ciel, fonds unis), puis le texte. Une rayure est un trait fin qui coupe le motif sans en suivre les lignes. Décris ce que tu vois dans "surface_recherche" AVANT de choisir "surface_niveau" ; « une_rayure » ou plus seulement pour un trait qui coupe nettement le motif. Un trait douteux ne change pas "surface_niveau" (exception à la règle du doute) : écris « à vérifier » et sa place.
4. Pas des défauts : le décor imprimé (nuages, tourbillons et dégradés du dos, texture de l'holo), le holo bleed, les erreurs d'impression, un reflet, le flou, la pochette. ${PSA_TEXTURE}
5. Poussière et empreintes (exception à la règle du doute) : un point posé SUR la surface, loin des coins et des bords, avec sa petite ombre, ou une trace grasse, s'essuie. Ne baisse aucune note ; écris « poussière ou empreinte probable : essuie et reprends la photo » et sa place. Un point blanc sur un coin ou un bord reste un défaut.
6. Défauts d'usine, comptés aussi, avec « (usine) » : traces de rouleaux (fines lignes verticales parallèles, en bas ou au dos) et ligne d'impression (trait droit sur toute la carte, fréquent sur les illustrations rares) = surface, « usure_legere » sauf si très marquées ; bordure noire écaillée = bords.
${PSA_DOUTE}
Réponds uniquement avec un objet JSON, sans texte autour :
{"visible": true ou false (false si la photo est trop floue, trop sombre ou ne montre pas la carte en entier), "coins_detail": {"hg": "constat du coin haut gauche", "hd": "…", "bd": "…", "bg": "…"}, "coins": "court constat, en précisant lesquels (haut gauche, bas droit…)", "bords": "court constat, en précisant où", "surface": "court constat", "defauts": ["liste des défauts vus, avec leur position"], "caches": ["parties de la carte cachées (doigt, reflet très fort, pochette, bord de la photo), avec leur position ; vide si rien n'est caché"], ${PSA_CHAMPS}, "fiabilite": "faible" | "moyenne" | "bonne", "notes": {"coins": 1 à 5, "bords": 1 à 5, "surface": 1 à 5} (5 = parfait, 4 = très léger défaut, 3 = usure visible, 2 = abîmé ou plié, 1 = très abîmé), "etat": "MT" | "NM" | "EX" | "GD" | "LP" | "PL" | "PO" (état Cardmarket probable de cette face ; une carte pliée est au mieux PL), "psa": [note PSA basse, note PSA haute] (fourchette probable d'après coins, bords et surface seulement, entiers de 1 à 10 ; la note est celle du PIRE défaut, jamais une moyenne), "zones": [{"critere": "coins" | "bords" | "surface", "x": position du défaut en % de la largeur de la PREMIÈRE photo, "y": en % de sa hauteur, "taille": rayon de la zone en % de la largeur, "quoi": {"fr": "ce défaut précis et où, en 6 mots maximum (ex. : coin haut gauche blanchi)", "en": "…", "it": "…", "es": "…", "de": "…"}}] (un repère par défaut vu, coins et bords de cette face compris, les plus graves d'abord, 8 au plus, vide si aucun ; chaque défaut cité dans les constats a son repère), "courts": {"fr": {"coins": "constat en 8 mots maximum", "bords": "…", "surface": "…"}, "en": {…}, "it": {…}, "es": {…}, "de": {…}} (les mêmes constats très courts dans ces 5 langues, pour une image partagée)}
${PSA_REGLES}
Une photo cache les petits défauts : mets "faible" si l'image ne permet pas de bien voir.
${IA_WRITE}`;
  // Ce qu'un doigt cache n'est ni parfait ni abîmé : sans cette règle, le doigt posé sur le bord droit du Gengar (28/11/2026)
  // passait pour une « irrégularité du bord », ou le bord sous le doigt pour « parfait ». Placée après BORDS_FACE, comme essayé.
  const BORDS_CACHES = `Parties cachées : la carte est souvent tenue avec les doigts. Un doigt, un reflet très fort, une pochette opaque ou le bord de la photo peuvent cacher une partie d'un bord, d'un coin ou de la surface. Ce n'est pas un défaut de la carte, mais tu ne peux pas juger cette partie. Liste-les dans le champ "caches" de l'objet JSON, avec ce qui les cache (par exemple « bord droit, au milieu : doigt »), vide si rien n'est caché. Pour le critère concerné, ne mets pas 5, et écris « à vérifier » avec la partie cachée dans son constat et dans ses constats courts.`;
  function smallJpeg(url) {
    return new Promise((ok, ko) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1568 / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', 0.9)); }; im.onerror = ko; im.src = url; });
  }
  /* Les photos d'une annonce, triées en une seule demande (23/12/2026 : « faut qu'on reconnaisse si c'est le front, le back
     et des angles, pour la surface, etc. ») : une planche numérotée, et pour chaque photo la face, ce qu'elle montre et sa lumière. */
  // « montre » d'abord : chaque case est décrite avant d'être classée
  const PHOTOS_OU = ['', 'hg', 'hd', 'bg', 'bd', 'bord', 'surface'];
  const PHOTOS_SCHEMA = obj({ photos: { type: 'array', items: obj({ n: N_, montre: { type: 'string' }, coins: { type: 'array', items: { type: 'string', enum: ['hg', 'hd', 'bg', 'bd'] } }, vue: { type: 'string', enum: ['entiere', 'gros_plan', 'autre'] }, face: { type: 'string', enum: ['recto', 'verso', 'inconnue'] }, ou: { type: 'string', enum: PHOTOS_OU }, droite: B_, lumiere_cote: B_ }) } });
  const PHOTOS_PROMPT = n => `Cette planche réunit les ${n} photos d'une annonce qui vend une carte à collectionner. Chaque photo porte son numéro au-dessus. Regarde chaque case et dis ce qu'elle montre : exactement ${n} objets, un par photo, dans l'ordre, sans en sauter. Presque toutes montrent la même carte, en entier ou de près.
- "montre" : ce que tu vois dans cette case, en 3 à 8 mots (ex. « carte entière de face », « coin haut droit du dos »).
- "coins" : la liste des coins de la carte réellement visibles dans la case ("hg", "hd", "bg", "bd"). Un coin hors de la photo ou coupé par son bord n'y est pas.
- "vue" : "entiere" seulement si les 4 coins sont visibles, "gros_plan" si on ne voit qu'une partie de la carte (un ou deux coins, un bord, l'illustration), "autre" seulement si cette carte n'y est pas du tout (autre carte, lot de plusieurs cartes, colis, texte, logo).
- "face" : "recto" (le côté illustré, avec le nom et le texte) ou "verso" (le dos, identique sur toutes les cartes du jeu). Si un gros plan ne permet pas de le savoir : "inconnue".
- "ou" : pour un gros plan seulement, la partie montrée, la carte étant remise à l'endroit : "hg" (coin haut gauche), "hd" (coin haut droit), "bg" (coin bas gauche), "bd" (coin bas droit), "bord", ou "surface" (illustration, holo, texte). Sinon "".
- "droite" : true si la carte est à l'endroit (haut de la carte en haut), false si elle est couchée ou à l'envers. Une carte juste un peu penchée est à l'endroit.
- "lumiere_cote" : true seulement si une lumière rasante ou un reflet fait clairement ressortir le relief ou l'holo de la surface.
Réponds uniquement avec un objet JSON, sans texte autour :
{"photos": [{"n": 1, "montre": "carte entière de face", "coins": ["hg", "hd", "bg", "bd"], "vue": "entiere", "face": "recto", "ou": "", "droite": true, "lumiere_cote": false}]}`;
  async function photosTri(urls) {
    const lues = await Promise.all(urls.map(u => u ? loadImg(u).catch(() => null) : null)), ou = lues.map((im, i) => im ? i : -1).filter(i => i >= 0); // photo pas chargée : pas de case vide
    if (!ou.length) return [];
    const ims = ou.map(i => lues[i]), nb = ims.length, C = 380, B = 34, col = Math.min(4, nb), cv = document.createElement('canvas');
    cv.width = col * C; cv.height = Math.ceil(nb / col) * (C + B); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
    ims.forEach((im, i) => { const x = i % col * C, y = Math.floor(i / col) * (C + B); g.fillStyle = '#000'; g.font = 'bold 26px sans-serif'; g.fillText(String(i + 1), x + 8, y + 27);
      const k = Math.min((C - 8) / im.naturalWidth, (C - 8) / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, x + (C - w) / 2, y + B + (C - h) / 2, w, h); });
    const j = await askClaude(iaAuth(), PHOTOS_PROMPT(nb), 1024, cv.toDataURL('image/jpeg', 0.88), null, PHOTOS_SCHEMA);
    return (Array.isArray(j.photos) ? j.photos : []).filter(p => p && Number.isInteger(+p.n) && ims[+p.n - 1] && ['entiere', 'gros_plan'].includes(p.vue))
      .map(p => ({ i: ou[+p.n - 1], vue: p.vue === 'entiere' && Array.isArray(p.coins) && new Set(p.coins).size < 4 ? 'gros_plan' : p.vue, // un coin manque : pas la carte entière (Lugia coupé à gauche, 23/12/2026)
      face: ['recto', 'verso'].includes(p.face) ? p.face : '', ou: PHOTOS_OU.includes(p.ou) ? p.ou : '', droite: p.droite !== false || p.face === 'verso', cote: p.lumiere_cote === true }));
  }
  const COINS_PROMPT = `Cette photo montre une carte à collectionner (format rectangle, coins arrondis), parfois prise un peu de biais ou penchée. Donne la position des 4 coins de la carte elle-même (le bord extérieur de la carte elle-même, pas le cadre de l'illustration, ni la pochette plastique, l'étui ou le toploader autour), en pourcentage de la largeur (x) et de la hauteur (y) de l'image, avec une décimale. Pour un coin arrondi, donne le point où les deux bords droits se croiseraient.
La carte est souvent tenue avec les doigts : si un doigt cache un coin ou un bord, prolonge les bords visibles en ligne droite et donne l'endroit où le coin caché se trouve (visible reste true).
Réponds uniquement avec un objet JSON, sans texte autour :
{"visible": true ou false, "face": "recto" ou "verso" (verso = le dos de la carte), "hg": [x, y], "hd": [x, y], "bd": [x, y], "bg": [x, y]}
(hg = haut gauche, hd = haut droit, bd = bas droit, bg = bas gauche de la carte, telle qu'on la lit).`;
  // Réponse libre (questions sur la carte), avec l'historique de la conversation
  async function askText(key, msgs, dataUrl, ctx, dataUrl2) {
    const img = u => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: u.split(',')[1] } });
    const sys = `Tu aides un collectionneur de cartes (Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon) qui prépare un envoi en gradation. Tu vois une photo d'une face de sa carte${dataUrl2 ? ', puis une photo de l\'autre face' : ''}. Réponds en ${IA_LANG}, simplement, en 2 à 5 phrases, sans titres ni listes longues. Sois honnête sur ce qu'une photo ne permet pas de voir. Ne donne pas de note officielle : parle d'estimation.${ctx ? `

Voici ce que l'écran lui montre déjà (mesuré ou calculé par l'appli, ce n'est pas lui qui l'a écrit : ne dis jamais « comme tu le dis ») :
${ctx}

Si une Analyse complète est indiquée, ne donne jamais une autre note ni une autre fourchette : reprends celle-ci telle quelle. Ne contredis pas ses constats ; tu peux les expliquer, préciser ce qui reste à vérifier et comment le vérifier. Si tu crois voir un défaut qu'elle ne cite pas, dis-le comme « à vérifier », sans changer la note.` : ''}`;
    const content = [];
    msgs.forEach((m, i) => content.push({ role: 'user', content: i === 0 ? [img(dataUrl), ...(dataUrl2 ? [img(dataUrl2)] : []), { type: 'text', text: m.q }] : m.q }, ...(m.a ? [{ role: 'assistant', content: m.a }] : [])));
    const res = await iaCall(key, { model: iaModel(), max_tokens: 4096, output_config: { effort: iaEffort() }, system: sys, messages: content });
    return res.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
  }
  // L'IA désigne, parmi les images officielles des versions possibles, celle qui est sur la photo (null si elle hésite)
  async function pickVersion(key, url, zoom, cards, name) {
    const cands = cards.map(c => { try { const l = PKM ? imgOrder(c, prefLang(c)).filter(x => x[0] !== '@')[0] : 'x'; return l ? { c, url: imgUrl(c, l, 'low') } : null; } catch (e) { return null; } }).filter(Boolean);
    if (cands.length < 2) return null;
    const extra = [...zoomBlocks(zoom)]; cands.forEach((x, i) => extra.push({ type: 'text', text: `Version ${i + 1} :` }, { type: 'image', source: { type: 'url', url: imgAbs(x.url) } }));
    const j = await askClaude(key, `La première image est une photo d'une carte « ${name} ». ${zoom ? 'L’image annoncée comme zoom est la même carte, en gros plan. ' : ''}Les images annoncées « Version 1 », « Version 2 »… sont les versions officielles possibles de cette carte. Compare l'illustration, le cadre, la couleur, le symbole et le texte, et dis laquelle est sur la photo.
Réponds uniquement avec un objet JSON : {"version": numéro de la version (0 si aucune ne correspond ou si tu hésites vraiment), "sur": true ou false}`, 300, url, extra, VERSION_SCHEMA);
    const n = parseInt(j.version, 10); return n >= 1 && n <= cands.length && j.sur !== false ? cands[n - 1].c : null;
  }
  /* Grille officielle PSA (psacard.com/gradingstandards) : la note ne dépasse jamais celle du pire défaut.
     Les niveaux viennent de l'IA (BORDS_PROMPT) ; ici on borne sa fourchette, pour qu'un pli ne ressorte jamais en PSA 6. */
  const PSA_PLAF = {
    plis: { leger: 4, net: 3, plusieurs: 2 },
    coins_niveau: { tres_leger: 8, leger: 7, effiloches: 6, debut_arrondi: 5, leg_arrondis: 4, arrondis: 3, tres_abimes: 2 },
    bords_niveau: { points: 8, points_nets: 7, encoches: 6, eclats: 5, usure_nette: 3 },
    surface_niveau: { usure_legere: 7, une_rayure: 6, rayures: 5, eraflures: 4 },
    /* Gros dégâts (20/12/2026 : « on compte les défauts et on donne des notes en fonction », « inspire-toi le plus
       possible des grilles ») : rien ne les demandait, une carte déchirée sans pli ni tache pouvait sortir trop haut.
       Grille PSA : PSA 1 = morceau manquant ou carte très décolorée ; PSA 1,5 exige une carte entière (ni grande déchirure,
       ni couche de papier arrachée, ni coin manquant) ; PSA 2 = usure évidente. CGC : Fair 1,5 = un défaut majeur (trou
       d'agrafe), Good 2 = un peu d'écriture. D'où : morceau ou couche en moins, grande déchirure (10 mm ou plus) = 1 ;
       petite déchirure, trou, dégât d'eau = 2. L'écriture (mention « MK » chez PSA, la note se lit environ 2 crans plus
       bas sans la mention) = 5 ; une bosse (enfoncement, non citée par PSA) = 6, plusieurs = 5 : ces trois derniers sont mon
       choix, à ajuster sur de vraies cartes gradées. */
    degats: { bosse: 6, bosses: 5, dechirure: 2, trou: 2, eau: 2, dechirure_grande: 1, manque: 1 },
  };
  /* Tache douteuse (15/12/2026, Raichu Fossile noté PSA 3 pour une « tache » que la lecture elle-même disait à vérifier) :
     une tache légère dont les défauts disent « à vérifier » ne plafonne pas la note, elle passe dans « À confirmer ».
     Une tache nette compte toujours. */
  const DOUTE_RE = /vérifier|confirmer|possible|peut-être|semble|check|maybe|possibl|verific|prüfen/i, TACHE_RE = /tache|marque|salet|spot|stain|mark|macchi|mancha|fleck/i;
  const tacheDouteuse = j => S2(j && j.taches) === 'legere' && (Array.isArray(j.defauts) ? j.defauts : []).some(d => typeof d === 'string' && TACHE_RE.test(d) && DOUTE_RE.test(d));
  /* Un seul point blanc minuscule sur toute la face, coins et bords réunis (30/12/2026 : « y a des PSA 10 avec des points blancs ») :
     le 10 reste possible, avant 9 au plus. Rend le critère touché ('coins' ou 'bords'), sinon ''. */
  const pointSeul = z => { const l = ['coins', 'bords'].flatMap(k => Object.values(z && z[k] && typeof z[k] === 'object' ? z[k] : {}).map(x => [k, S2(x)])).filter(x => x[1] && x[1] !== 'net' && x[1] !== 'cache');
    return l.length === 1 && l[0][1] === (l[0][0] === 'coins' ? 'pointe' : 'un_point') ? l[0][0] : ''; };
  /* Un seul petit point blanc sur un bord du dos, rien d'autre sur ses bords ni ses coins (31/12/2026, Lugia V : « pourquoi on a
     perdu 2 points PSA avec juste ce point blanc ? ») : « 8 à 9 », avant 8 au mieux. La lecture par zones compte déjà les points
     (pointSeul, plus haut) ; ici, la lecture habituelle, et les deux lectures une fois les autres défauts retirés par le propriétaire.
     La place vient des repères : un seul, et sa phrase dit UN point (« points », « blanchi », « net »… restent à 8).
     corr : lecture corrigée (defauts.js), dont le constat d'origine parle encore des défauts retirés. */
  const UN_POINT = /\bpoint\b/i, PAS_UN_POINT = /points|plusieurs|quelques|blanchi|trait|ligne|continu|usure|usé|éclat|encoche|gros|large|\bnets?\b/i;
  function unPointDos(j, side, corr) {
    if (!j || typeof j !== 'object') return false;
    const Z = (Array.isArray(j.zones) ? j.zones : []).filter(z => z && (z.critere === 'bords' || z.critere === 'coins')), z = Z[0], t = z && S2((z.quoi && z.quoi.fr) || z.quoi), avant = Z.some(x => x.un);
    Z.forEach(x => { delete x.un; });
    const un = side === 'verso' && S2(j.bords_niveau) === 'points' && S2(j.coins_niveau) === 'parfaits' && Z.length === 1 && z.critere === 'bords' && UN_POINT.test(t) && !PAS_UN_POINT.test(t) && (corr ? corr.ok !== false : !/points/i.test(S2(j.bords)));
    if (!un && !avant) return false;
    const v = j.plaf_vote || {}, lu = v.lab && v.lab.bords_niveau === 'points' ? +v.caps.bords_niveau : 0;
    j.plaf_vote = { caps: { ...v.caps, bords_niveau: un ? Math.max(9, lu) : 8 }, lab: { ...v.lab, bords_niveau: 'points' } };
    if (un) z.un = true;
    const p = psaCap(j, side); if (p.cap === (un ? 9 : 8)) { j.psa = [p.cap - 1, p.cap]; j.plafond = p; }
    return un;
  }
  window.CallItPSA = { PLAF: PSA_PLAF, tacheDouteuse, pointSeul, unPointDos }; // pour l'avis CallIt! (app/analyse.js, ctrGrader) : la limite PSA de chaque critère
  // Plafond PSA d'une face : { cap, k } (k = ce qui limite : plis, taches, coins_niveau…), ou cap 10 si rien
  function psaCap(j, side) {
    let cap = 10, k = '';
    const t = (c, kk) => { if (c && c < cap) { cap = c; k = kk; } };
    // Plusieurs lectures (fusion, plus bas) : le plafond du critère est celui des lectures réunies, tant que son niveau n'a pas
    // été changé depuis (correction du propriétaire, trait confirmé en comparant avec l'image officielle)
    const pv = j && j.plaf_vote && j.plaf_vote.caps && j.plaf_vote.lab ? j.plaf_vote : null;
    const vote = kk => pv && pv.caps[kk] != null && pv.lab[kk] === S2(j[kk]) ? +pv.caps[kk] : null;
    // (un critère que la majorité des lectures dit sans défaut ne porte pas la mention « PSA … au plus » : k reste vide)
    Object.entries(PSA_PLAF).forEach(([kk, m]) => t(vote(kk) != null ? vote(kk) : m[S2(j && j[kk])], vote(kk) != null && !m[S2(j[kk])] ? '' : kk));
    const ta = S2(j && j.taches);
    if (vote('taches') != null) t(vote('taches'), ta === 'legere' || ta === 'nette' ? 'taches' : '');
    else if ((ta === 'legere' && !tacheDouteuse(j)) || ta === 'nette') t(side === 'verso' ? (ta === 'nette' ? 4 : 7) : 3, 'taches');
    // Coins ET bords abîmés sur la même face (06/12/2026, Mew blanchi : 4 coins blanchis et des bords blancs partout, 5 donné,
    // « j'aurais dit 4 ») : un cran de moins, PSA juge la carte dans son ensemble.
    const cc = vote('coins_niveau') != null ? vote('coins_niveau') : PSA_PLAF.coins_niveau[S2(j && j.coins_niveau)] || 10, cb = vote('bords_niveau') != null ? vote('bords_niveau') : PSA_PLAF.bords_niveau[S2(j && j.bords_niveau)] || 10;
    if (cc <= 5 && cb <= 5) t(Math.max(1, Math.min(cc, cb) - 1), cc <= cb ? 'coins_niveau' : 'bords_niveau');
    // Écriture ou encre (20/12/2026) : PSA ne plafonne pas, il note la carte puis ajoute « MK » ; sans mention, environ 2 notes de moins
    // (forums Collectors et Beckett, retours de collectionneurs). On enlève 2 notes et on affiche MK.
    if (j && j.mk === true) { cap = Math.max(1, cap - 2); if (!k) k = 'degats'; }
    return { cap, k };
  }
  function psaPlafond(j, side) {
    if (!j || typeof j !== 'object') return j;
    const { cap, k } = psaCap(j, side);
    if (Array.isArray(j.psa) && j.psa.length === 2) { const a = Math.min(+j.psa[0], +j.psa[1]), b = Math.max(+j.psa[0], +j.psa[1]); const hi = Math.min(b, cap); j.psa = [Math.max(1, Math.min(a, hi - 1)), hi]; } // toujours une fourchette : la photo cache une partie de la surface
    else if (cap < 10) j.psa = [Math.max(1, cap - 1), cap];
    // Un pli : la surface n'est pas mieux que « abîmée ou pliée » (2/5), et la carte est au mieux PL chez Cardmarket
    if (S2(j.plis) && !['aucun', 'doute'].includes(S2(j.plis))) { // « doute » : pli possible, à vérifier, sans baisser la note
      if (j.notes) j.notes.surface = Math.min(+j.notes.surface || 2, 2);
      if (['MT', 'NM', 'EX', 'GD', 'LP'].includes(S2(j.etat))) j.etat = 'PL';
    }
    j.plafond = { cap, k }; unPointDos(j, side); return j;
  }
  /* Plusieurs lectures de la même face (15/12/2026 : « on devrait toujours retomber sur les mêmes résultats à chaque
     scan »). Mesuré le 15/12 sur 5 photos lues 8 fois chacune sans rien changer : en Rapide, la même photo donne les coins
     « parfaits » ou « très léger défaut » au hasard, donc PSA 10 ou 8 selon l'essai (la grille n'a pas de 9). Une seule lecture
     ne peut pas être constante : l'IA ne lit jamais deux fois pareil, et aucun réglage ne l'y oblige.
     On lit donc la face plusieurs fois en même temps, puis une règle fixe réunit les lectures, critère par critère (pli,
     tache, coins, bords, surface), d'après le plafond PSA que chaque lecture donne à ce critère :
     - lectures proches (2 points d'écart au plus) : la moyenne. « Parfaits » pour l'une et « très léger » pour les autres : 9 ;
     - lectures éloignées (un pli vu par une seule) : ce que dit la majorité, avec 1 point de moins si une lecture a vu pire.
     Un défaut compte donc s'il est vu par la majorité ; vu par une seule lecture, il enlève 1 point au plus.
     Sur les lectures enregistrées (outils/essai_fusion.mjs), une lecture tombe à 2 points ou plus de la note la plus fréquente
     jusqu'à 1 fois sur 4 ; avec trois lectures, 4 fois sur 100 au pire : la note tient sur deux notes voisines. Les textes et les repères viennent de la lecture la plus proche du
     résultat. */
  const VOTE_ORD = {
    plis: ['aucun', 'doute', 'leger', 'net', 'plusieurs'], taches: ['aucune', 'legere', 'nette'],
    coins_niveau: ['parfaits', 'tres_leger', 'leger', 'effiloches', 'debut_arrondi', 'leg_arrondis', 'arrondis', 'tres_abimes'],
    bords_niveau: ['parfaits', 'points', 'points_nets', 'encoches', 'eclats', 'usure_nette'],
    surface_niveau: ['parfaite', 'usure_legere', 'une_rayure', 'rayures', 'eraflures'],
  };
  const VOTE_CRIT = { coins_niveau: 'coins', bords_niveau: 'bords', surface_niveau: 'surface' };
  const medBas = xs => xs.slice().sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)], medHaut = xs => xs.slice().sort((a, b) => a - b)[Math.ceil((xs.length - 1) / 2)];
  // Plafond d'un critère dans une lecture seule (10 = rien)
  const capLecture = (v, kk, side) => { const n = S2(v && v[kk]); return kk === 'taches' ? ((n === 'legere' && !tacheDouteuse(v)) || n === 'nette' ? (side === 'verso' ? (n === 'nette' ? 4 : 7) : 3) : 10) : (PSA_PLAF[kk][n] || 10); };
  // Plafonds de plusieurs lectures réunis : moyenne s'ils sont proches, sinon majorité (1 point de moins si une lecture a vu pire)
  function capVote(xs) {
    const s = xs.slice().sort((a, b) => a - b), n = s.length; if (!n) return 10;
    if (s[n - 1] - s[0] <= 2) return Math.round(s.reduce((a, b) => a + b, 0) / n - 1e-9);
    const m = s[Math.ceil((n - 1) / 2)]; return s[0] < m ? m - 1 : m;
  }
  function fusion(votes, side) {
    const tous = (votes || []).filter(v => v && typeof v === 'object');
    if (tous.length < 2) return tous[0] || null;
    const V = tous.filter(v => v.visible !== false);
    if (V.length * 2 <= tous.length) return tous.find(v => v.visible === false) || tous[0]; // la majorité ne voit pas bien la carte
    const lab = {};
    Object.entries(VOTE_ORD).forEach(([k, ord]) => { const r = V.map(v => ord.indexOf(S2(v[k]))).filter(i => i >= 0); if (r.length) lab[k] = ord[medBas(r)]; });
    // La lecture la plus proche du résultat donne les textes et les repères (un pli ou une tache en désaccord pèse double)
    const accord = v => Object.keys(lab).reduce((a, k) => a + (S2(v[k]) === lab[k] ? (k === 'plis' || k === 'taches' ? 2 : 1) : 0), 0);
    const rep = V.reduce((b, v) => accord(v) > accord(b) ? v : b, V[0]), o = JSON.parse(JSON.stringify(rep)), liste = a => Array.isArray(a) ? a : [];
    Object.assign(o, lab);
    // Un critère où cette lecture n'est pas du même avis : son texte et ses repères viennent d'une lecture qui l'est
    Object.entries(VOTE_CRIT).forEach(([kk, k]) => {
      if (lab[kk] == null || S2(rep[kk]) === lab[kk]) return;
      const src = V.find(v => S2(v[kk]) === lab[kk]); if (!src) return;
      if (src[k] != null) o[k] = src[k];
      if (src.courts && typeof src.courts === 'object') { o.courts = o.courts && typeof o.courts === 'object' ? o.courts : {}; Object.keys(src.courts).forEach(l => { if (src.courts[l] && src.courts[l][k] != null) o.courts[l] = Object.assign({}, o.courts[l], { [k]: src.courts[l][k] }); }); }
      if (k === 'coins' && src.coins_detail) o.coins_detail = JSON.parse(JSON.stringify(src.coins_detail));
      o.zones = [...liste(o.zones).filter(z => !z || z.critere !== k), ...JSON.parse(JSON.stringify(liste(src.zones).filter(z => z && z.critere === k)))];
    });
    // Un pli vu par une minorité : « pli possible, à vérifier » (1 point de moins, voir capVote)
    if (lab.plis === 'aucun' && V.some(v => PSA_PLAF.plis[S2(v.plis)])) { lab.plis = 'doute'; o.plis = 'doute'; }
    const caps = {}; [...Object.keys(PSA_PLAF), 'taches'].forEach(kk => { caps[kk] = capVote(V.map(v => capLecture(v, kk, side))); });
    o.plaf_vote = { caps, lab: Object.fromEntries(Object.keys(caps).map(kk => [kk, S2(o[kk])])) };
    if (V.some(v => v.notes && typeof v.notes === 'object')) { o.notes = Object.assign({}, o.notes); ['coins', 'bords', 'surface'].forEach(k => { const xs = V.map(v => Math.round(+((v.notes || {})[k]))).filter(x => x >= 1 && x <= 5); if (xs.length) o.notes[k] = medHaut(xs); }); }
    const rang = (k, ord, med) => { const r = V.map(v => ord.indexOf(S2(v[k]))).filter(i => i >= 0); if (r.length) o[k] = ord[med(r)]; };
    rang('etat', ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'], medBas); rang('fiabilite', ['bonne', 'moyenne', 'faible'], medHaut);
    // La fourchette de l'IA : réunie par la même règle que les plafonds ; psaPlafond la borne ensuite avec les plafonds réunis
    const ps = V.map(v => Array.isArray(v.psa) && v.psa.length === 2 && v.psa.every(x => isFinite(+x)) ? [Math.min(+v.psa[0], +v.psa[1]), Math.max(+v.psa[0], +v.psa[1])] : null).filter(Boolean);
    if (ps.length) o.psa = [capVote(ps.map(p => p[0])), capVote(ps.map(p => p[1]))]; else delete o.psa;
    o.lectures = V.length; return o;
  }
  /* Combien de lectures par face. Précis (Sonnet) et Expert : une seule, la même photo y donne la même note à 1 point près
     (mesuré le 15/12/2026). Rapide (Haiku, environ 12 fois moins cher) : 3 avec la clé de l'appareil ; 2 par le relais de
     CallIt!, dont le ticket d'une analyse permet 3 appels par face (analyse_bords.sql), bords compris. Sans ticket, chaque appel au relais
     compterait comme une lecture de plus : une seule. */
  const nLectures = () => iaModel() !== 'claude-haiku-5-5' ? 1 : iaKey() ? 3 : anaTicket ? 2 : 1;
  /* Le tri des traits trouvés en comparant avec l'image officielle (traits.js) ne compte qu'en Précis ou Expert. En Rapide,
     il répondait au hasard (15/12/2026, 8 essais par photo) : le même trait était dit pli, rayure, reflet ou dessin, et le
     Poussifeu, carte propre, sortait « plié » ou « rayé » une fois sur deux (PSA 3–4 ou 5–6 au lieu de 9–10). Plusieurs
     lectures n'y changent rien : la majorité disait « pli » sur un trait que le Précis dit 4 fois sur 4 ne pas en être un. */
  const traitsTries = () => iaModel() !== 'claude-haiku-5-5';
  /* Lecture par zones (15/12/2026 : « des analyses qualitatives et le plus proche de la réalité »). En Précis et en
     Expert, le programme découpe lui-même la carte en gros plans (4 coins, bords en 6 morceaux, surface en 2 moitiés ou en 4 blocs selon la taille de la photo) ; l'IA tranche
     chaque zone avec un code fermé, sans note, sans fourchette et sans texte à rédiger ; la note sort de la grille PSA et les
     textes des 5 langues viennent de l'appli. Mesuré le 15/12 sur 5 photos lues 3 fois : la même note 15 fois sur 15 (avec
     l'ancienne demande, 1 point d'écart), réponse 3 fois plus courte, environ 35 % moins cher. En Rapide, ces mêmes questions
     donnent encore des notes au hasard (Gengar 10, 4 puis 6) : le Rapide garde les lectures réunies ci-dessus.
     Essais : outils/essai_zones.mjs. */
  const zonesMode = () => iaModel() !== 'claude-haiku-5-5';
  /* 20/12/2026 (Feunard V : coin bas droit arraché, papier à nu, écrit « légèrement arrondi, PSA 4 au plus ») : les
     comptes ne pouvaient pas descendre sous « arrondi » (4). Deux échelons de plus : arrondi_net (3) = pointe arrondie avec
     au moins 3 mm de carton à nu, ou 6 mm de carton à nu ; abime (2) = coin que la lecture cite comme abîmé (couche
     arrachée, morceau manquant, coin plié ou écrasé à plat). 4 mm de carton à nu sans arrondi : « arrondi » (4). */
  const Z_COINS = { net: 10, pointe: 9, blanchi: 8, blanc_net: 7, effiloche: 6, arrondi_debut: 5, arrondi: 4, arrondi_net: 3, abime: 2 };
  const Z_BORDS = { net: 10, un_point: 9, points: 8, points_nets: 7, encoches: 6, eclats: 5, usure: 3 };
  const Z_OU = {
    hg: ['haut gauche', 'top left', 'alto a sinistra', 'arriba a la izquierda', 'oben links'], hd: ['haut droit', 'top right', 'alto a destra', 'arriba a la derecha', 'oben rechts'],
    bg: ['bas gauche', 'bottom left', 'basso a sinistra', 'abajo a la izquierda', 'unten links'], bd: ['bas droit', 'bottom right', 'basso a destra', 'abajo a la derecha', 'unten rechts'],
    gauche_haut: ['bord gauche, en haut', 'left edge, upper half', 'bordo sinistro, in alto', 'borde izquierdo, arriba', 'linker Rand, oben'], gauche_bas: ['bord gauche, en bas', 'left edge, lower half', 'bordo sinistro, in basso', 'borde izquierdo, abajo', 'linker Rand, unten'],
    droit_haut: ['bord droit, en haut', 'right edge, upper half', 'bordo destro, in alto', 'borde derecho, arriba', 'rechter Rand, oben'], droit_bas: ['bord droit, en bas', 'right edge, lower half', 'bordo destro, in basso', 'borde derecho, abajo', 'rechter Rand, unten'],
    haut: ['bord du haut', 'top edge', 'bordo superiore', 'borde superior', 'oberer Rand'], bas: ['bord du bas', 'bottom edge', 'bordo inferiore', 'borde inferior', 'unterer Rand'],
  };
  const Z_QUOI = {
    pointe: ['minuscule point blanc', 'tiny white dot', 'minuscolo punto bianco', 'punto blanco diminuto', 'winziger weißer Punkt'], blanchi: ['légèrement blanchi', 'slight whitening', 'leggermente sbiancato', 'ligeramente blanqueado', 'leicht weiß'],
    blanc_net: ['blanc net à la pointe', 'clear white at the tip', 'bianco evidente sulla punta', 'blanco marcado en la punta', 'deutlich weiße Spitze'], usure_traces: ['légères traces de frottement', 'faint rub marks', 'lievi tracce di sfregamento', 'leves marcas de roce', 'leichte Reibspuren'],
    effiloche: ['effiloché', 'frayed', 'sfilacciato', 'deshilachado', 'ausgefranst'], arrondi_debut: ['début d’arrondi', 'starting to round', 'inizio di arrotondamento', 'empieza a redondearse', 'beginnt abzurunden'],
    arrondi: ['arrondi', 'rounded', 'arrotondato', 'redondeado', 'abgerundet'], arrondi_net: ['arrondi, carton à nu', 'rounded, bare cardboard', 'arrotondato, cartone a vista', 'redondeado, cartón a la vista', 'abgerundet, Karton sichtbar'], abime: ['très abîmé', 'heavily damaged', 'molto rovinato', 'muy dañado', 'stark beschädigt'],
    un_point: ['un petit point blanc', 'one small white dot', 'un puntino bianco', 'un puntito blanco', 'ein kleiner weißer Punkt'], points: ['quelques points blancs', 'a few white dots', 'alcuni puntini bianchi', 'algunos puntos blancos', 'einige weiße Punkte'],
    points_nets: ['points blancs nets', 'clear white dots', 'puntini bianchi evidenti', 'puntos blancos marcados', 'deutliche weiße Punkte'], encoches: ['petites encoches', 'small nicks', 'piccole tacche', 'pequeñas muescas', 'kleine Kerben'],
    eclats: ['éclats', 'chips', 'scheggiature', 'desconchones', 'Abplatzer'], usure: ['trait blanc continu', 'continuous white line', 'tratto bianco continuo', 'línea blanca continua', 'durchgehend weiße Linie'],
    degat_bosse: ['une bosse', 'a dent', 'un’ammaccatura', 'una abolladura', 'eine Delle'], degat_bosses: ['plusieurs bosses', 'several dents', 'più ammaccature', 'varias abolladuras', 'mehrere Dellen'],
    degat_ecriture: ['écriture ou encre', 'writing or ink', 'scritta o inchiostro', 'escritura o tinta', 'Beschriftung oder Tinte'], degat_dechirure: ['petite déchirure', 'small tear', 'piccolo strappo', 'pequeño desgarro', 'kleiner Riss'],
    degat_dechirure_grande: ['grande déchirure', 'large tear', 'grande strappo', 'desgarro grande', 'großer Riss'], degat_trou: ['trou', 'hole', 'foro', 'agujero', 'Loch'],
    degat_eau: ['dégât d’eau', 'water damage', 'danno da acqua', 'daño por agua', 'Wasserschaden'], degat_manque: ['morceau ou couche de papier en moins', 'missing piece or paper layer', 'pezzo o strato di carta mancante', 'falta un trozo o una capa de papel', 'fehlendes Stück oder Papierschicht'],
    cache: ['caché, à vérifier', 'hidden, to check', 'nascosto, da verificare', 'oculto, por comprobar', 'verdeckt, zu prüfen'],
    pli_leger: ['pli léger', 'light crease', 'piega leggera', 'pliegue leve', 'leichter Knick'], pli_net: ['pli net', 'clear crease', 'piega netta', 'pliegue marcado', 'deutlicher Knick'], pli_plusieurs: ['plusieurs plis', 'several creases', 'più pieghe', 'varios pliegues', 'mehrere Knicke'],
    ray_une: ['une rayure', 'one scratch', 'un graffio', 'un arañazo', 'ein Kratzer'], ray_plusieurs: ['plusieurs rayures', 'several scratches', 'più graffi', 'varios arañazos', 'mehrere Kratzer'], ray_eraflures: ['éraflures', 'scuffs', 'abrasioni', 'rozaduras', 'Schrammen'],
    usure_legere: ['légère usure', 'light wear', 'leggera usura', 'desgaste leve', 'leichte Abnutzung'], usure_nette: ['usure nette', 'clear wear', 'usura evidente', 'desgaste marcado', 'deutliche Abnutzung'],
    tache_legere: ['tache légère', 'light stain', 'macchia leggera', 'mancha leve', 'leichter Fleck'], tache_nette: ['tache nette', 'clear stain', 'macchia netta', 'mancha marcada', 'deutlicher Fleck'],
    tache_point: ['petit point, à vérifier', 'small dot, to check', 'puntino, da verificare', 'puntito, por comprobar', 'kleiner Punkt, zu prüfen'],
    poil: ['poil ou fil probable, à vérifier : essuie et reprends la photo', 'likely a hair or thread, to check: wipe and retake the photo', 'probabile pelo o filo, da verificare: pulisci e rifai la foto', 'probable pelo o hilo, por comprobar: limpia y repite la foto', 'wohl ein Haar oder Faden, zu prüfen: abwischen und neu fotografieren'],
    ok_coins: ['coins nets', 'sharp corners', 'angoli netti', 'esquinas nítidas', 'scharfe Ecken'], ok_bords: ['bords nets', 'clean edges', 'bordi netti', 'bordes limpios', 'saubere Kanten'], ok_surface: ['aucun défaut relevé', 'no defect found', 'nessun difetto rilevato', 'ningún defecto detectado', 'kein Mangel gefunden'],
    coin: ['coin', 'corner', 'angolo', 'esquina', 'Ecke'],
  };
  const Z_LG = ['fr', 'en', 'it', 'es', 'de'];
  /* L'IA compte et mesure, elle ne choisit plus un mot (15/12/2026 : « est-ce qu'on devrait pas plutôt lui demander
     combien il compte de points blancs ? […] faut donner des échelles pour pas qu'il y ait de place à l'interprétation »).
     Mesuré le même jour sur 7 faces lues 3 fois : le verso du Mew blanchi donne 6, 3, 4, 4, 15 et 10 points blancs par
     morceau de bord aux 3 lectures et 25 à 31 mm de blanc continu, là où les mots donnaient « points nets » ou « usure »
     (PSA 7 ou 3). Chaque défaut de surface compté est donné avec sa position (« on peut lui dire d'identifier ce
     qu'il compte ») : c'est son repère sur la photo, et le Mew en toploader ne sort plus 3, 0 puis 2 rayures mais aucune aux
     3 lectures. Le texte ci-dessous est celui qui a été mesuré : ne pas le retoucher sans remesurer en ligne.
     31/12/2026, une même carte pliée notée 4 ou 6 : photographiée de face, il ne reste du pli qu'un trait de 3 mm dans la bordure.
     Ce trait était signalé 12 fois sur 12, mais appelé « pli » 8 fois et « rayure » 4 fois : le pli devait traverser le texte ou
     le dessin, pas la bordure. Un trait qui part du bord de la carte est maintenant un pli, jamais une rayure : « pli » 12 fois sur
     12, aucun sur la même photo au trait effacé (4 lectures) ni sur 4 cartes sans pli (6 lectures).
     Le même soir, la tranche blanche de la carte, éclairée sur tout un bord et coupée par endroits, était comptée 3 points ou rien
     (PSA 7-8 ou 9-10 sur la même photo). La relever à part (« bords_ligne ») suffit : 5 lectures sur 5 sans point. Lui dire de ne pas
     la compter ne sert à rien (4 sur 5 avec les 3 points). L'appli n'en déduit rien : cette ligne suit aussi des bords vraiment
     usés, dont les points doivent rester comptés (14 autres photos, 2 lectures chacune : usure toujours relevée ; un seul écart,
     un dos très usé sort un cran plus bas, 1-2 au lieu de 2-3). */
  const ZONES_PROMPT = (side, { nb, taille }) => `Tu es un correcteur PSA. Voici le ${side === 'verso' ? 'verso' : 'recto'} d'une carte à collectionner (63 mm de large, 88 mm de haut), puis des gros plans découpés par un programme : les 4 coins, les bords en 6 morceaux, ${nb > 2 ? 'la surface en ' + nb + ' blocs qui se recouvrent un peu' : 'les 2 moitiés'}. Tu ne donnes aucun avis : tu COMPTES et tu MESURES ce que tu vois vraiment sur les gros plans. Le décor imprimé, la texture ou le motif de l'holo (fines stries régulières), un reflet, le flou, une pochette ne comptent pas. Une zone cachée par un doigt, un reflet ou la pochette : -1.
Coins : pour chaque coin, la longueur en mm de la zone blanche (carton à nu) à la pointe : 0 si la pointe est intacte, 0.3 pour un point minuscule, 1, 2, 3… Et la liste des coins dont la pointe est arrondie ou écrasée. Et la liste des coins vraiment abîmés : couche imprimée arrachée ou décollée, morceau manquant, coin plié ou écrasé à plat.
Bords : pour chaque morceau, combien de points blancs distincts tu comptes sur la tranche et la bordure (0, 1, 2… ; 15 s'il y en a plus de 15), et la longueur en mm du plus long trait blanc continu (0 s'il n'y en a pas). La liste des morceaux où une fine ligne blanche régulière suit tout le bord, même coupée. Et la liste des morceaux où il manque de la matière : éclat, encoche, bord dentelé ou déchiré. Sur les images des bords, chaque morceau est coupé en 5 cases séparées par un blanc, numérotées de 1 à 5 (le numéro est écrit à côté de la case). Pour chaque morceau qui a un point ou un trait blanc, donne la liste de TOUTES les cases où un point ou un trait blanc se voit, dans l'ordre croissant. Dès que tu comptes au moins un point ou une longueur sur un morceau, sa liste doit contenir au moins une case ; liste vide [] si le morceau est net.
Pour la surface, tu donnes la liste de ce que tu comptes, un élément par défaut, chacun avec sa place : "bloc", le numéro du bloc où tu le vois le mieux, et sa position en pixels dans l'image de CE bloc (${taille[0]} de large, ${taille[1]} de haut). Un défaut visible sur deux blocs compte une seule fois. Une liste vide si tu n'en vois aucun.
Pli : une ligne régulière, droite ou à peine courbe, de largeur constante, plus claire ou plus sombre, qui traverse le texte, le dessin ou la bordure sans suivre l'impression, ou un reflet qui se casse. Un trait fin qui part du bord de la carte et y entre sur 2 mm ou plus est un pli, jamais une rayure. Pour chacun, sa longueur en mm, ses deux bouts (x1, y1 et x2, y2) et sa place en 8 mots.
Poil ou fil : un trait très fin, ondulé ou courbe de façon irrégulière, posé sur la carte, souvent avec une petite ombre.
Rayure : un trait fin qui coupe le motif sans en suivre les lignes, sans toucher le bord de la carte. Pour chacune, ses deux bouts.
Tache : une zone salie ou décolorée, avec sa taille en mm (un point de moins de 1 mm compte, avec sa taille).
Gros dégâts : la liste de ceux que tu vois vraiment, un élément par dégât, avec sa position et sa taille en mm : "dechirure" (papier déchiré), "manque" (morceau de carte ou couche de papier en moins), "trou" (trou d'épingle, d'agrafe ou perforation), "ecriture" (stylo, crayon, feutre ou tampon ajouté), "bosse" (creux ou enfoncement dans le carton), "eau" (carte gondolée ou auréole d'eau). Liste vide si tu n'en vois aucun.
Frottements : part de la surface qui a perdu son brillant ou porte des traces de frottement, en % (0 si aucune).
Réponds uniquement avec cet objet JSON, sans texte autour :
{"visible": true ou false, "coins_blanc_mm":{"hg":0,"hd":0,"bg":0,"bd":0},"coins_arrondis":[],"coins_abimes":[],"bords_points":{"gauche_haut":0,"gauche_bas":0,"droit_haut":0,"droit_bas":0,"haut":0,"bas":0},"bords_continu_mm":{"gauche_haut":0,"gauche_bas":0,"droit_haut":0,"droit_bas":0,"haut":0,"bas":0},"bords_ligne":[],"bords_eclats":[],"bords_case":{"gauche_haut":[],"gauche_bas":[],"droit_haut":[],"droit_bas":[],"haut":[],"bas":[]},"plis":[{"mm":0,"bloc":0,"x1":0,"y1":0,"x2":0,"y2":0,"ou":""}],"poils":[{"bloc":0,"x":0,"y":0}],"rayures":[{"bloc":0,"x1":0,"y1":0,"x2":0,"y2":0}],"taches":[{"mm":0,"bloc":0,"x":0,"y":0}],"degats":[{"quoi":"","mm":0,"bloc":0,"x":0,"y":0}],"frottements_pct":0}`;
  /* Les comptes deviennent des codes par zone et des plafonds PSA, par une échelle fixe :
     - coin, blanc à la pointe : 0 mm = 10 ; jusqu'à 0,3 mm = 9 ; 1 mm = 8 ; 2 mm = 7 ; 3 mm = 6 ; plus = 5 ; pointe arrondie = 4 ;
     - bords, points blancs sur toute la face : 0 = 10 ; 1 = 9 ; 2 à 5 = 8 ; 6 à 15 = 7 ; plus = 6 ;
     - bords, blanc continu additionné : 2 mm = 6 ; 6 mm = 5 ; 15 mm = 4 ; 30 mm = 3 ;
     - pli : un seul de 20 mm au plus = léger (4), plus long = net (3), plusieurs = 2 ;
     - rayures : une = 6, plusieurs = 5 ; frottements : 2 % = 8, 10 % = 7, 25 % = 5 ;
     - tache : moins de 1,5 mm = point à vérifier, jusqu'à 4 mm = pâle, au-delà = nette. */
  // cases d'un morceau de bord où le défaut se voit : liste de 1 à 5 (un nombre seul = ancienne forme de réponse)
  const casesDe = v => [...new Set((Array.isArray(v) ? v : [v]).map(x => Math.round(+x)).filter(x => x >= 1 && x <= 5))].sort((a, b) => a - b);
  const pliNet = mm => mm > 20;
  function zonesComptes(c) {
    if (!c || typeof c !== 'object' || !c.coins_blanc_mm || typeof c.coins_blanc_mm !== 'object' || !c.bords_points || typeof c.bords_points !== 'object') return null;
    if (c.visible === false) return { visible: false, coins: {}, bords: {} };
    const num = v => isFinite(+v) ? +v : 0, arr = Array.isArray(c.coins_arrondis) ? c.coins_arrondis.map(S2) : [], abi = Array.isArray(c.coins_abimes) ? c.coins_abimes.map(S2) : [], ecl = (Array.isArray(c.bords_eclats) ? c.bords_eclats.map(S2) : []).filter(k => Z_OU[k] && k.length > 2), cont = c.bords_continu_mm && typeof c.bords_continu_mm === 'object' ? c.bords_continu_mm : {};
    const z = { visible: true, coins: {}, bords: {}, comptes: c };
    ['hg', 'hd', 'bg', 'bd'].forEach(k => { const mm = num(c.coins_blanc_mm[k]); z.coins[k] = mm < 0 ? 'cache' : abi.includes(k) ? 'abime' : (arr.includes(k) && mm >= 3) || mm >= 6 ? 'arrondi_net' : arr.includes(k) || mm >= 4 ? 'arrondi' : mm <= 0 ? 'net' : mm <= 0.3 ? 'pointe' : mm <= 1 ? 'blanchi' : mm <= 2 ? 'blanc_net' : mm <= 3 ? 'effiloche' : 'arrondi_debut'; });
    let T = 0, S = 0;
    Object.keys(Z_OU).filter(k => k.length > 2).forEach(k => { const n = num(c.bords_points[k]), mm = num(cont[k]); if (n < 0 || mm < 0) { z.bords[k] = 'cache'; return; } T += n; S += mm; z.bords[k] = mm >= 2 ? 'usure' : ecl.includes(k) ? 'eclats' : n <= 0 ? 'net' : n === 1 ? 'un_point' : n <= 5 ? 'points' : 'points_nets'; });
    /* Place du défaut le long de chaque morceau de bord (15/12/2026 : « entourer le défaut, bien centré sur le cercle »,
       puis « elle peut pas cartographier chacune des pièces ? »). Chaque morceau est envoyé en 5 cases numérotées, séparées par
       un blanc, rien n'est dessiné sur la carte ; l'IA donne la case. Essais du même jour : un % demandé à l'IA était faux (Munch :
       10 % au lieu de 55 %), des cases dessinées SUR l'image changeaient les comptes ; les cases séparées donnent la même case
       3 fois sur 3 (Gengar verso, 5 morceaux) et les mêmes notes sur 7 faces sur 8. */
    const bc = c.bords_case && typeof c.bords_case === 'object' ? c.bords_case : {}, ou = c.bords_ou || {}; z.bordsOu = {}; Object.keys(z.bords).forEach(k => { const l = casesDe(bc[k]); /* 1 ou 2 cases voisines : cercle au milieu ; défaut étalé sur 3 cases ou plus : pas de cercle */ if (l.length && l[l.length - 1] - l[0] <= 1 && z.bords[k] !== 'net' && z.bords[k] !== 'cache') z.bordsOu[k] = ou[k] || (l[0] + l[l.length - 1]) * 10 - 10; }); // bords lus à part : la place exacte, [x, y] (bords30Comptes)
    /* Éclats (20/12/2026, bords ébréchés du Feunard V écrits « trait blanc continu ») : de la matière en moins sur un morceau = 5
       au plus (« Éclats »), sur 2 ou 3 morceaux = 4, sur 4 ou plus = 3. Un morceau qui a aussi un trait continu garde « usure ». */
    const E = ecl.filter(k => z.bords[k] !== 'cache').length;
    z.caps = { bords: Math.min(T <= 0 ? 10 : T <= 1 ? 9 : T <= 5 ? 8 : T <= 15 ? 7 : 6, S < 2 ? 10 : S < 6 ? 6 : S < 15 ? 5 : S < 30 ? 4 : 3, E <= 0 ? 10 : E === 1 ? 5 : E <= 3 ? 4 : 3) };
    // Listes avec positions ; un simple nombre (ancienne forme de la réponse) est accepté, sans repère
    const liste = (v, garde) => Array.isArray(v) ? v.filter(p => p && typeof p === 'object' && garde(p)) : Array.from({ length: Math.max(0, Math.round(num(v))) }, () => ({}));
    const ici = p => num(p.x) > 0 || num(p.y) > 0, vu = p => ici(p) || p.sansPlace === true, plis = liste(c.plis, p => num(p.mm) > 0), poils = liste(c.poils, vu), rayures = liste(c.rayures, vu);
    const taches = Array.isArray(c.taches) ? liste(c.taches, p => num(p.mm) > 0) : num(c.taches) > 0 && num(c.tache_mm) > 0 ? [{ mm: num(c.tache_mm) }] : [];
    const fr = num(c.frottements_pct), nt = taches.length, tm = Math.max(0, ...taches.map(t => num(t.mm))), tcode = mm => mm < 1.5 ? 'point' : mm <= 4 ? 'legere' : 'nette';
    z.plis = !plis.length ? 'aucun' : plis.length > 1 ? 'plusieurs' : pliNet(num(plis[0].mm)) ? 'net' : 'leger';
    z.ou = plis.length ? S2(plis[0].ou) : '';
    z.poil = poils.length > 0; z.rayures = !rayures.length ? 'aucune' : rayures.length === 1 ? 'une' : rayures.length <= 3 ? 'plusieurs' : 'eraflures'; // 4 rayures ou plus : « éraflures » (4), niveau que rien n'atteignait avant le 20/12/2026
    z.usure = fr < 2 ? 'non' : fr < 10 ? 'traces' : fr < 25 ? 'legere' : 'nette';
    z.taches = nt <= 0 || tm <= 0 ? 'aucune' : tcode(tm);
    // Gros dégâts : chacun devient un code de la grille (PSA_PLAF.degats) ; 2 bosses ou plus = « bosses »
    const DG = { dechirure: 1, manque: 1, trou: 1, ecriture: 1, bosse: 1, eau: 1 }, dg = (Array.isArray(c.degats) ? c.degats : []).filter(p => p && typeof p === 'object' && DG[S2(p.quoi)] && vu(p));
    const nb = dg.filter(p => S2(p.quoi) === 'bosse').length, dcode = p => { const q = S2(p.quoi); return q === 'dechirure' && num(p.mm) >= 10 ? 'dechirure_grande' : q === 'bosse' && nb >= 2 ? 'bosses' : q; };
    z.degats = dg.map(p => [dcode(p), Math.min(100, num(p.x)), Math.min(100, num(p.y))]);
    // Un repère par défaut de surface que l'IA a situé : [code du texte, x, y] en % de la carte découpée
    z.reperes = [...dg.map(p => ['degat_' + dcode(p), p]), ...plis.map(p => ['pli_' + z.plis, p]), ...rayures.map(p => ['ray_une', p]), ...taches.map(p => ['tache_' + tcode(num(p.mm)), p]), ...poils.map(p => ['poil', p])]
      .filter(([, p]) => ici(p)).map(([code, p]) => [code, Math.min(100, num(p.x)), Math.min(100, num(p.y))]);
    return z;
  }
  /* Blanc déjà imprimé (23/12/2026, Dracaufeu 103/100 : « j'ai l'impression que le blanc est sur la page de base »).
     Sa bordure jaune passe au blanc en haut et en bas des deux côtés, sur toutes les cartes de ce set : « trait blanc continu »
     tombait sur cette impression. Calcul simple sur l'image officielle, sans IA : le long de chaque bord, là où l'officielle est
     blanche alors que le reste de sa bordure est en couleur, un blanc compté sur la photo n'est pas un défaut.
     Une bordure de couleur égale partout (jaune, grise, blanche) ne change donc rien. Les coins, les éclats et le verso ne sont
     pas touchés. Renvoie, par morceau de bord, les cases (1 à 5) imprimées en blanc, ou null si l'image ne se lit pas. */
  function bordsImprimes(off, marge = 0) { // marge : où commence la première case, en mm depuis le coin (0 : tout le côté)
    try {
      const W = 300, H = Math.round(W * 88 / 63), c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(off, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, med = l => l.sort((a, b) => a - b)[l.length >> 1];
      // Une ligne de bord : couleur du milieu de la bande de 0,4 à 1,7 % (la bordure est parfois étroite d'un côté) → [saturation, clarté]
      const ligne = (k, i) => {
        const R = [], G = [], B = [];
        for (let e = 1; e <= 5; e++) { const x = k === 'g' ? e : k === 'd' ? W - 1 - e : i, y = k === 'h' ? e : k === 'b' ? H - 1 - e : i, q = (y * W + x) * 4; if (d[q + 3] < 250) continue; R.push(d[q]); G.push(d[q + 1]); B.push(d[q + 2]); }
        if (!R.length) return null; const v = [med(R), med(G), med(B)], M = Math.max(...v); return [M ? 1 - Math.min(...v) / M : 0, M];
      };
      const L = {}, sats = []; // les coins arrondis (5 % de la largeur) sont laissés de côté : on y voit le fond de l'image
      [['g', H], ['d', H], ['h', W], ['b', W]].forEach(([k, n]) => { const m = Math.round(0.05 * W); L[k] = Array.from({ length: n }, (_, i) => i < m || i >= n - m ? null : ligne(k, i)); L[k].forEach(v => { if (v) sats.push(v[0]); }); });
      if (!sats.length) return null; const ref = med(sats), blanc = v => v[1] > 190 && v[0] < 0.45 && ref - v[0] > 0.3;
      const cases = (l, a, b) => [1, 2, 3, 4, 5].filter(q => { const t = l.slice(Math.round(a + (b - a) * (q - 1) / 5), Math.round(a + (b - a) * q / 5)).filter(Boolean); return t.length > 3 && t.filter(blanc).length >= 0.3 * t.length; });
      const h = marge / 88 * H, w = marge / 63 * W;
      return { gauche_haut: cases(L.g, h, H / 2), gauche_bas: cases(L.g, H / 2, H - h), droit_haut: cases(L.d, h, H / 2), droit_bas: cases(L.d, H / 2, H - h), haut: cases(L.h, w, W - w), bas: cases(L.b, w, W - w) };
    } catch (e) { return null; } // image illisible (CORS…) : la lecture reste telle quelle
  }
  // Les comptes d'une face sans le blanc déjà imprimé. Ce qui est écarté reste écrit dans la réponse (« imprime »), rien n'est caché.
  function zonesSansImprime(c, imp) {
    if (!c || !imp || !c.bords_points || typeof c.bords_points !== 'object') return c;
    const num = v => isFinite(+v) ? +v : 0, bc = c.bords_case && typeof c.bords_case === 'object' ? c.bords_case : {}, co = c.bords_continu_mm && typeof c.bords_continu_mm === 'object' ? c.bords_continu_mm : {};
    const o = Object.assign({}, c, { bords_points: { ...c.bords_points }, bords_continu_mm: { ...co }, bords_case: { ...bc } }), ote = {};
    Object.keys(imp).forEach(k => {
      const vues = casesDe(bc[k]), n = num(c.bords_points[k]), mm = num(co[k]), dedans = vues.filter(q => imp[k].includes(q)); if (!dedans.length || n < 0 || mm < 0 || (!n && !mm)) return;
      const reste = vues.filter(q => !imp[k].includes(q)), part = reste.length / vues.length;
      o.bords_case[k] = reste; o.bords_points[k] = Math.ceil(n * part); o.bords_continu_mm[k] = Math.round(mm * part * 10) / 10; ote[k] = { cases: dedans, points: n, mm };
    });
    return Object.keys(ote).length ? Object.assign(o, { imprime: ote }) : c;
  }
  /* Les bords, lus à part (1/1/2027). La question des zones montre les bords parmi 6 à 8 images et attend 14 réponses : l'agent y rate de
     petits blancs. Une deuxième question, envoyée en même temps, lui montre les bords seuls, 2 fois plus gros, en 30 cases
     numérotées (gros-plans.js, casesBords) ; il écrit ce qu'il voit dans chaque case, l'appli compte et conclut. Mesuré sur 30 photos
     (47 lectures, Sonnet 5.5) : un trait de 4 mm vu à chaque fois (0 sur 4 avant), 12 petits blancs là où la question des zones en
     voyait 0 à 3, environ 30 blancs sur 35 sur 10 photos jamais montrées ; relue, la même note des bords 9 fois sur 10. Le texte et les
     images sont ceux qui ont été mesurés (un mot changé donnait de moins bonnes réponses) : ne pas les retoucher sans remesurer en
     ligne. Essais : outils/essai_bords.mjs. */
  const BORDS30_PROMPT = side => `Tu es un correcteur PSA. Voici les bords du ${side === 'verso' ? 'verso' : 'recto'} d'une carte à collectionner (63 mm de large, 88 mm de haut), agrandis et découpés par un programme en 30 cases numérotées. Chaque case montre un bout du bord, couché : le fond de la photo est en haut, la carte est en bas. Les cases 1 à 20 montrent 8 mm de bord, les cases 21 à 30 en montrent 11.
Tu ne donnes aucun avis. Pour chaque case, tu écris ce que tu vois au bord de la carte :
"net" : rien.
"marque" et sa longueur en mm : un point ou un trait blanc dont tu vois le début et la fin. "marque 0.3" pour un point minuscule, "marque 4" pour un trait de 4 mm. Écris-en autant que tu en vois.
"ligne" : une ligne claire suit le bord d'un bout à l'autre de la case.
"eclat" : il manque de la matière, encoche ou bord dentelé.
"reflet" : de la lumière couvre la bordure de la carte.
"cache" : le bord de la carte ne se voit pas.
Plusieurs réponses pour une case si besoin, séparées par une virgule : "ligne, marque 0.5".
Réponds uniquement avec cet objet JSON, sans texte autour :
{${Array.from({ length: 30 }, (_, i) => `"${i + 1}":"net"`).join(',')}}`;
  const BORDS30_MM = 3.5; // la première case commence à 3,5 mm du coin
  // La réponse, case par case : ses mots (dit), la longueur de chaque marque (mm), et s'il y a une ligne, un éclat, un bord caché. Une case
  // sans réponse : lecture ratée, comme toute réponse illisible
  function bords30Cases(j) {
    return Array.from({ length: 30 }, (_, i) => {
      const dit = [].concat(j && j[i + 1]).join(', '), m = dit.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2').split(',').map(x => /^\s*(net|marque|ligne|eclat|reflet|cache)[a-z]{0,2}\s*([\d.]*)/.exec(x)).filter(Boolean);
      if (!m.length) throw new Error('bords : case ' + (i + 1) + ' illisible');
      const a = k => m.some(x => x[1] === k); return { dit, mm: m.filter(x => x[1] === 'marque').map(x => parseFloat(x[2]) || 0), ligne: a('ligne'), eclat: a('eclat'), cache: a('cache') };
    });
  }
  /* Des 30 cases aux comptes des 6 morceaux de bord, par des règles fixes (l'agent ne juge rien) :
     - chaque marque est un point blanc ; la plus longue du morceau, à partir de 1 mm, est son trait blanc ;
     - une ligne qui suit toute la case ne compte pas : c'est la lampe ou la tranche de la carte ;
     - un éclat compte si la même case montre aussi du blanc, et si elle n'est pas délavée par la lampe (mesuré dans gros-plans.js) ;
       sans blanc, il vaut un seul point pour le morceau ; sous la lampe, rien ;
     - les 5 cases cachées, sans marque : morceau caché.
     Le blanc déjà imprimé (imp, voir bordsImprimes) ne compte pas. Ce que l'agent a écrit reste dans la réponse (« bords_vus »). */
  function bords30Comptes(vu, b, imp) {
    const o = { bords_points: {}, bords_continu_mm: {}, bords_eclats: [], bords_case: {}, bords_ou: {}, bords_vus: { lampe: b.lampe } }, ote = {};
    vu.forEach((c, i) => { if (c.dit !== 'net') o.bords_vus[i + 1] = c.dit; });
    Object.keys(Z_OU).filter(k => k.length > 2).forEach((k, i) => {
      const l = vu.slice(i * 5, i * 5 + 5).map((c, q) => Object.assign({ q: q + 1, n: i * 5 + q + 1 }, c)), deja = c => !!imp && imp[k].includes(c.q);
      const nb = t => t.reduce((n, c) => n + c.mm.length, 0), trait = t => { const mm = Math.max(0, ...t.flatMap(c => c.mm)); return mm >= 1 ? mm : 0; };
      const marques = l.filter(c => c.mm.length), vraies = marques.filter(c => !deja(c)), eclats = l.filter(c => c.eclat && !b.lampe.includes(c.n)), sur = eclats.some(c => !deja(c) && (c.mm.length || c.ligne));
      if (vraies.length < marques.length) ote[k] = { cases: marques.filter(deja).map(c => c.q), points: nb(marques), mm: trait(marques) };
      const cache = !marques.length && l.every(c => c.cache), ici = l.filter(c => vraies.includes(c) || eclats.includes(c));
      o.bords_points[k] = cache ? -1 : Math.min(15, nb(vraies) + (eclats.length && !sur ? 1 : 0)); o.bords_continu_mm[k] = cache ? -1 : trait(vraies); if (sur) o.bords_eclats.push(k);
      o.bords_case[k] = ici.map(c => c.q); if (ici.length) { const [p, r] = [ici[0], ici[ici.length - 1]].map(c => b.places[c.n - 1]); o.bords_ou[k] = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2]; } // au milieu, entre la première et la dernière case
    });
    return Object.keys(ote).length ? Object.assign(o, { imprime: ote }) : o;
  }
  // Les bords d'une face, lus et comptés ; null sans contours de la carte. plP : ses images (zonesPlanches), offP : l'image officielle
  async function bords30Lire(side, plP, offP) {
    const { bords: b } = await plP; if (!b) return null;
    const [j, off] = await Promise.all([askClaude(iaAuth(), BORDS30_PROMPT(side), 1024, b.images[0], [{ type: 'text', text: 'Cases 21 à 30, le haut puis le bas :' }, jpegBlock(b.images[1])], null, 'Cases 1 à 20, les deux grands côtés :'), side === 'recto' ? offP : null]);
    return bords30Comptes(bords30Cases(j), b, off ? bordsImprimes(off, BORDS30_MM) : null);
  }
  // Les bords à part (b) pour une lecture j de la même face : rien si la carte ne s'y voit pas ; si leur question a raté, la face est à refaire
  function bordsVus(b, j) { if (!b || !j || typeof j !== 'object' || j.visible === false) return null; if (b.rate) throw b.rate; return b; }
  /* Les mêmes comptes posés sur une lecture habituelle (un zoom n'a pas trouvé sa place) : le pire des deux avis reste, comme pour la
     surface par morceaux (surfacePoser) ; à égalité, celui des bords à part, qui dit où. */
  function bordsPoser(j, c, side, box) {
    const n = 'bords_niveau', b = zonesVersJ(zonesComptes(Object.assign({ visible: true, coins_blanc_mm: {} }, c)), side, box), v = j.plaf_vote || {}, cap = b.plaf_vote.caps[n], avant = v.caps && v.lab && v.lab[n] === S2(j[n]) ? +v.caps[n] : PSA_PLAF[n][S2(j[n])] || 10;
    if (b[n] === 'parfaits' || cap > avant) return j;
    const autres = l => (Array.isArray(l) ? l : []).filter(z => z && z.critere !== 'bords'), E = ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
    Object.assign(j, { [n]: b[n], bords: b.bords, plaf_vote: { caps: { ...v.caps, [n]: cap }, lab: { ...v.lab, [n]: b[n] } }, zones: [...b.zones, ...autres(j.zones)], defauts: [...b.defauts, ...(Array.isArray(j.defauts) ? j.defauts : [])], notes: { ...j.notes, bords: Math.min(+(j.notes || {}).bords || 5, b.notes.bords) } });
    j.courts = Object.fromEntries(Z_LG.map(l => [l, { ...(j.courts || {})[l], bords: b.courts[l].bords }])); if (E.indexOf(S2(j.etat)) < E.indexOf(b.etat)) j.etat = b.etat;
    return j;
  }
  // La carte découpée sur ses contours (1,2 % de fond autour), puis les planches de gros plans, chacune avec son nom écrit dessus :
  // gros-plans.js les fait depuis la photo d'origine. o : { url : adresse de im, zooms : à poser dessus, bords : aussi les bords à part }
  async function zonesPlanches(im, L, o) {
    const p = await CallItGrosPlans.planches(im, L, o), [url, ...l] = p.images, NC = ['gauche', 'droite'], NR = ['haut', 'bas'];
    const textes = ['Planche des 4 coins, agrandis :', 'Planche des bords gauche et droit, agrandis, en 4 moitiés :', 'Planche des bords du haut et du bas, agrandis :',
      ...p.blocs.map((_, i) => p.cols > 1 ? `Bloc ${i + 1}, ${NR[i >> 1]} ${NC[i % 2]} de la carte, agrandi :` : `Bloc ${i + 1}, moitié ${i ? 'basse' : 'haute'} de la carte, agrandie :`)];
    return { url, box: p.box, extra: l.flatMap((u, i) => [{ type: 'text', text: textes[i] }, jpegBlock(u)]), nb: p.blocs.length, taille: p.taille, blocs: p.blocs, bords: p.bords }; // tous les blocs ont la même taille
  }
  /* Place d'un défaut de surface sur la carte (31/12/2026). Demandée en % de la carte entière, elle sortait en % du bloc agrandi où
     l'IA voyait le défaut : un trait à 20 % du bord gauche écrit 6 % ou 54 %, donc un cercle à côté. L'IA donne maintenant le numéro
     du bloc et des pixels dans ce bloc ; ici, x et y deviennent le milieu du défaut en % de la carte découpée. Un défaut dont le
     bloc n'existe pas compte quand même (« sansPlace »), sans cercle. */
  function zonesPlacer(z, p) {
    if (!z || typeof z !== 'object') return z;
    const num = v => isFinite(+v) ? +v : 0, part = (v, n) => Math.max(0, Math.min(1, v / n));
    const place = d => {
      if (!d || typeof d !== 'object') return d;
      const b = p.blocs[Math.round(num(d.bloc)) - 1], B = ('x1' in d ? [[d.x1, d.y1], [d.x2, d.y2]] : [[d.x, d.y]]).map(q => q.map(num)).filter(q => q[0] > 0 || q[1] > 0);
      if (!B.length) return Object.assign({}, d, { x: 0, y: 0 }); // le modèle de réponse rendu tel quel : rien n'a été vu
      if (!b) return Object.assign({}, d, { x: 0, y: 0, sansPlace: true });
      const C = B.map(([x, y]) => [b[0] + part(x, p.taille[0]) * b[2], b[1] + part(y, p.taille[1]) * b[3]]), fin = C[C.length - 1];
      return Object.assign({}, d, { x: (C[0][0] + fin[0]) / 2, y: (C[0][1] + fin[1]) / 2 }, C[1] ? { bouts: C } : {});
    };
    const o = Object.assign({}, z); ['plis', 'poils', 'rayures', 'taches', 'degats'].forEach(k => { if (Array.isArray(z[k])) o[k] = z[k].map(place); });
    if (o.plis) o.plis = plisUneFois(o.plis);
    return o;
  }
  // Plafond PSA d'un groupe de zones (coins ou bords) : la pire zone ; 3 zones touchées ou plus, pour un défaut encore léger
  // (8 ou 9), coûtent 1 point de plus (PSA 8 : « très léger effilochage sur un ou deux coins »)
  function zonesGroupe(o, M) {
    const v = Object.values(o || {}).map(x => M[S2(x)]).filter(Boolean); if (!v.length) return 10;
    const m = Math.min(...v); return m >= 10 ? 10 : Math.max(1, m - (m >= 8 && v.filter(x => x < 10).length >= 3 ? 1 : 0));
  }
  /* Bords : pas de saut de 4 points pour un seul mot (15/12/2026, verso du Mew blanchi lu 6 fois : toujours les 4 coins
     blanchis et des points blancs nets sur 4 morceaux, mais le bord du haut dit « points nets » ou « usure » selon la lecture,
     donc 7 ou 3). Règles fixes : du blanc continu sur un seul morceau = 4 (3 dès deux morceaux) ; des points nets ou pire sur
     3 morceaux ou plus = 5 au plus ; et, avec des bords à 5 ou moins, les 4 coins tous touchés coûtent 1 point de plus.
     Ce Mew sort alors 3 ou 4 (« j'aurais dit 4 », puis « 3 c'est très bien »). */
  function zonesBords(z) {
    const v = Object.values(z.bords || {}).map(x => Z_BORDS[S2(x)]).filter(Boolean); let cb = zonesGroupe(z.bords, Z_BORDS);
    if (cb === 3 && v.filter(x => x <= 3).length === 1) cb = 4;
    if (v.filter(x => x <= 7).length >= 3) cb = Math.min(cb, 5);
    const c = Object.values(z.coins || {}).map(x => Z_COINS[S2(x)]).filter(Boolean);
    if (cb <= 5 && c.length === 4 && c.every(x => x <= 8)) cb = Math.max(1, cb - 1);
    return cb;
  }
  // Les codes des zones deviennent la lecture habituelle de la face (niveaux, plafonds, notes, textes, repères), par des règles fixes
  function zonesVersJ(z, side, box) {
    if (!z || typeof z !== 'object' || !z.coins || typeof z.coins !== 'object' || !z.bords || typeof z.bords !== 'object') return null;
    if (z.visible === false) return { visible: false };
    const li = Math.max(0, Z_LG.indexOf(typeof UI === 'string' ? UI : 'fr')), [bx, by, bw, bh] = box, maj = s => s.charAt(0).toUpperCase() + s.slice(1);
    /* 21/12/2026 (Ectoplasma DP : « 7 à 8 avec 7 défauts ?! », puis « oui corrige ») : PSA 8 = un très léger blanc sur
       UN OU DEUX coins ; « plusieurs coins » = 7. Trois coins touchés ou plus, même par un point minuscule, avec des points blancs
       sur les bords de la même face : 7 au plus (avant : 8). */
    const cb = z.caps && isFinite(+z.caps.bords) ? +z.caps.bords : zonesBords(z), nct = Object.values(z.coins || {}).map(x => Z_COINS[S2(x)]).filter(x => x && x < 10).length;
    const cc = Math.min(zonesGroupe(z.coins, Z_COINS), nct >= 3 && cb < 10 ? 7 : 10), pl = ['leger', 'net', 'plusieurs'].includes(S2(z.plis)) ? S2(z.plis) : 'aucun';
    const ray = S2(z.rayures), us = S2(z.usure), ta = S2(z.taches), poil = z.poil === true;
    const cs = Math.min({ une: 6, plusieurs: 5, eraflures: 4 }[ray] || 10, { traces: 8, legere: 7, nette: 5 }[us] || 10);
    const niv = (cap, t) => t.find(([c]) => cap >= c)[1];
    const DGC = d => d === 'ecriture' ? 8 : PSA_PLAF.degats[d]; // l'écriture ne plafonne pas (2 notes de moins, psaCap) : 8 sert au rang et à la note de surface
    const dgs = [...new Set((Array.isArray(z.degats) ? z.degats : []).map(d => S2(d[0])).filter(d => DGC(d)))].sort((a, b) => DGC(a) - DGC(b)), dcap = dgs.length ? DGC(dgs[0]) : 10;
    const j = {
      visible: true, zones_lues: { coins: z.coins, bords: z.bords, plis: S2(z.plis), rayures: ray, usure: us, taches: ta, poil, ...(z.comptes ? { comptes: z.comptes, box } : {}) },
      plis: pl, taches: ta === 'legere' || ta === 'nette' ? ta : 'aucune', degats: dgs[0] || 'aucun', ...(dgs.includes('ecriture') ? { mk: true } : {}),
      coins_niveau: niv(cc, [[10, 'parfaits'], [8, 'tres_leger'], [7, 'leger'], [6, 'effiloches'], [5, 'debut_arrondi'], [4, 'leg_arrondis'], [3, 'arrondis'], [0, 'tres_abimes']]),
      bords_niveau: niv(cb, [[10, 'parfaits'], [8, 'points'], [7, 'points_nets'], [6, 'encoches'], [5, 'eclats'], [0, 'usure_nette']]),
      surface_niveau: niv(cs, [[10, 'parfaite'], [7, 'usure_legere'], [6, 'une_rayure'], [5, 'rayures'], [0, 'eraflures']]),
    };
    // Les plafonds exacts (9 pour un seul point blanc : la grille des niveaux n'a pas de 9), lus par psaCap tant que le niveau n'a pas été corrigé
    j.plaf_vote = { caps: { coins_niveau: cc, bords_niveau: cb, surface_niveau: cs }, lab: { coins_niveau: j.coins_niveau, bords_niveau: j.bords_niveau, surface_niveau: j.surface_niveau } };
    const seul = pointSeul(z); if (seul) j.plaf_vote.caps[seul + '_niveau'] = 10; // le défaut reste cité, il ne plafonne plus
    // Tache pâle au recto : 5 au plus, pas 3 (le recto du même Mew sortait 7, 7 puis 3 pour une « tache légère » lue une fois sur 3) ; une tache nette reste à 3
    if (ta === 'legere' && side !== 'verso') { j.plaf_vote.caps.taches = 5; j.plaf_vote.lab.taches = 'legere'; }
    const cap = psaCap(j, side).cap; j.psa = [Math.max(1, cap - 1), cap];
    const n5 = c => c >= 10 ? 5 : c >= 8 ? 4 : c >= 6 ? 3 : c >= 4 ? 2 : 1;
    j.notes = { coins: n5(cc), bords: n5(cb), surface: Math.min(n5(cs), n5(dcap), pl !== 'aucun' ? 2 : 5, j.taches !== 'aucune' ? (side === 'verso' && ta === 'legere' ? 3 : 2) : 5) };
    j.etat = pl !== 'aucun' ? (pl === 'leger' ? 'PL' : 'PO') : cap >= 9 ? 'NM' : cap >= 7 ? 'EX' : cap >= 6 ? 'GD' : cap >= 5 ? 'LP' : cap >= 3 ? 'PL' : 'PO';
    // Ce qui a été trouvé, zone par zone, le plus grave d'abord : [critère, plafond, endroit, code, x, y] (x, y en % de la carte découpée)
    const P = { hg: [4, 3], hd: [96, 3], bg: [4, 97], bd: [96, 97], gauche_haut: [1.4, 27], gauche_bas: [1.4, 73], droit_haut: [98.6, 27], droit_bas: [98.6, 73], haut: [50, 1.4], bas: [50, 98.6] }; // bords : sur la tranche elle-même, où se voit l'usure (la zone envoyée dépasse la carte de 1,2 % de la photo)
    const vus = [], caches = [];
    Object.entries(z.coins).forEach(([k, v]) => { v = S2(v); if (!Z_OU[k]) return; if (v === 'cache') caches.push(['coins', k]); else if (Z_COINS[v] && v !== 'net') vus.push(['coins', Z_COINS[v], k, v]); });
    Object.entries(z.bords).forEach(([k, v]) => { v = S2(v); if (!Z_OU[k]) return; if (v === 'cache') caches.push(['bords', k]); else if (Z_BORDS[v] && v !== 'net') vus.push(['bords', Z_BORDS[v], k, v]); });
    const surf = []; // [plafond, code]
    dgs.forEach(d => surf.push([DGC(d), 'degat_' + d]));
    if (pl !== 'aucun') surf.push([{ leger: 4, net: 3, plusieurs: 2 }[pl], 'pli_' + pl]);
    if (j.taches !== 'aucune') surf.push([side === 'verso' ? (ta === 'nette' ? 4 : 7) : ta === 'nette' ? 3 : 5, 'tache_' + ta]);
    if ({ une: 1, plusieurs: 1, eraflures: 1 }[ray]) surf.push([{ une: 6, plusieurs: 5, eraflures: 4 }[ray], 'ray_' + ray]);
    if (us === 'traces' || us === 'legere' || us === 'nette') surf.push([{ traces: 8, legere: 7, nette: 5 }[us], 'usure_' + us]);
    surf.sort((a, b) => a[0] - b[0]);
    const doutes = [...(ta === 'point' ? ['tache_point'] : []), ...(poil ? ['poil'] : [])];
    const dp = l => l ? ': ' : ' : ', nomZone = (crit, k, l) => crit === 'coins' ? Z_QUOI.coin[l] + ' ' + Z_OU[k][l] : Z_OU[k][l];
    // Le constat d'un critère, dans une langue : chaque zone touchée, la pire d'abord, puis les zones cachées
    const constat = (crit, l, court) => {
      if (crit === 'surface') { const t = [...surf.map(s => Z_QUOI[s[1]][l]), ...doutes.map(d => Z_QUOI[d][l])]; return maj((court ? t.slice(0, 2) : t).join(', ') || Z_QUOI.ok_surface[l]); }
      const v = vus.filter(x => x[0] === crit).sort((a, b) => a[1] - b[1]), c = caches.filter(x => x[0] === crit);
      const t = [...v.map(x => Z_OU[x[2]][l] + dp(l) + Z_QUOI[x[3]][l]), ...c.map(x => Z_OU[x[1]][l] + dp(l) + Z_QUOI.cache[l])];
      if (!t.length) return maj(Z_QUOI['ok_' + crit][l]);
      return maj(court && t.length > 1 ? t[0] + ' (+' + (t.length - 1) + ')' : t.join(l ? '; ' : ' ; '));
    };
    ['coins', 'bords', 'surface'].forEach(k => { j[k] = constat(k, li); });
    j.courts = {}; Z_LG.forEach((lg, l) => { j.courts[lg] = { coins: constat('coins', l, true), bords: constat('bords', l, true), surface: constat('surface', l, true) }; });
    j.coins_detail = {}; ['hg', 'hd', 'bd', 'bg'].forEach(k => { const v = S2(z.coins[k]); j.coins_detail[k] = v === 'net' || !Z_QUOI[v] ? Z_QUOI.ok_coins[li] : Z_QUOI[v][li]; });
    const ou = S2(z.ou), place = isFinite(+z.x) && +z.x > 0 && isFinite(+z.y) && +z.y > 0, sx = +z.x, sy = +z.y;
    j.defauts = [...vus.sort((a, b) => a[1] - b[1]).map(x => nomZone(x[0], x[2], li) + dp(li) + Z_QUOI[x[3]][li]), ...surf.map(s => Z_QUOI[s[1]][li] + (ou ? ' (' + ou + ')' : '')), ...doutes.map(d => Z_QUOI[d][li] + (ou && !surf.length ? ' (' + ou + ')' : ''))];
    j.caches = caches.map(x => nomZone(x[0], x[1], li));
    j.fiabilite = caches.length > 2 ? 'faible' : caches.length ? 'moyenne' : 'bonne';
    const quoi = f => Object.fromEntries(Z_LG.map((lg, l) => [lg, f(l)])), pos = (px, py) => ({ x: bx + px * bw / 100, y: by + py * bh / 100 });
    /* Chaque défaut porte son type (couleur du cercle à l'écran) : usure blanche, pli, rayure, tache, ou « doute » (poil, point
       à vérifier). Un morceau de bord dont l'IA a donné la case est centré sur cette case (« cas » : le cercle fait la taille de la case,
       le défaut est dedans) ; sinon le repère reste au milieu du morceau et « large » le dit : pas de cercle. */
    const BO = z.bordsOu || {}, ouB = k => { if (Array.isArray(BO[k])) return BO[k]; const o = +BO[k]; if (!(o > 0)) return null; return k === 'haut' ? [o, 2.5] : k === 'bas' ? [o, 97.5] : [k.indexOf('gauche') === 0 ? 3 : 97, (/_bas$/.test(k) ? 50 : 0) + o / 2]; };
    const typeDe = code => /^degat/.test(code) ? 'degat' : /^pli/.test(code) ? 'pli' : /^ray/.test(code) ? 'ray' : code === 'poil' || code === 'tache_point' ? 'doute' : /^tache/.test(code) ? 'tache' : 'usure';
    j.zones = [...vus.map(x => { const o = x[0] === 'bords' ? ouB(x[2]) : null, p = o || P[x[2]]; return Object.assign({ critere: x[0], type: 'usure', taille: (o ? 9 : 5) * bw / 100, quoi: quoi(l => nomZone(x[0], x[2], l) + dp(l) + Z_QUOI[x[3]][l]), cap: x[1] }, x[0] === 'bords' ? (o ? { cas: true } : { large: true }) : {}, pos(p[0], p[1])); }),
      ...(Array.isArray(z.reperes) ? z.reperes.map(([code, px, py]) => Object.assign({ critere: 'surface', type: typeDe(code), taille: 7 * bw / 100, quoi: quoi(l => Z_QUOI[code][l]), cap: (surf.find(s => s[1] === code || (code === 'ray_une' && /^ray_/.test(s[1]))) || [10])[0] }, pos(px, py))) : []),
      ...(!Array.isArray(z.reperes) && place && (surf.length || doutes.length) ? [Object.assign({ critere: 'surface', type: typeDe((surf[0] || [0, doutes[0]])[1]), taille: 7 * bw / 100, quoi: quoi(l => Z_QUOI[(surf[0] || [0, doutes[0]])[1]][l]), cap: surf.length ? surf[0][0] : 10 }, pos(sx, sy))] : [])]
      .sort((a, b) => a.cap - b.cap).slice(0, 8).map(({ cap: _c, ...r }) => r);
    return j;
  }
  // Le point du trait [a, b] le plus près de p : sa part le long du trait (k, de 0 à 1) et sa distance (d)
  const versTrait = (p, [a, b]) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return { k, d: Math.hypot(p[0] - a[0] - k * x, p[1] - a[1] - k * y) }; };
  /* Écart entre deux défauts d'une face, en % de la largeur : du milieu de l'un jusqu'au trait de l'autre quand ses deux bouts sont
     connus (31/12/2026 : pli de 25 mm éclairé de côté, dont il ne reste qu'un bout de 3 mm sur la photo de face). Moins de 10 % :
     le même défaut. */
  const zonesEcart = (a, b) => { const P = ([x, y]) => [+x || 0, (+y || 0) * 1.4], m = d => P([d.x, d.y]), T = d => Array.isArray(d.bouts) ? d.bouts.map(P) : [m(d), m(d)]; return Math.min(versTrait(m(a), T(b)).d, versTrait(m(b), T(a)).d); };
  const zonesPres = (a, b) => zonesEcart(a, b) < 10;
  // Deux traits { t : ses deux bouts, m : son milieu, long } au même endroit : le milieu du plus court est sur l'autre trait, et ses
  // deux bouts sur la même ligne, à « max » près
  const memeTrait = (s, t, max) => { const [c, l] = s.long <= t.long ? [s, t] : [t, s], [a, z] = l.t, ligne = p => Math.abs((z[0] - a[0]) * (p[1] - a[1]) - (z[1] - a[1]) * (p[0] - a[0])) / (l.long || 1); return Math.max(versTrait(c.m, l.t).d, ...c.t.map(ligne)) <= max; };
  // Un pli écrit deux fois sur la même photo, la ligne entière puis un de ses morceaux (31/12/2026, 22 et 9 mm : « plusieurs plis ») :
  // le plus long compte, une fois. Deux plis qui se croisent ou se touchent restent deux plis. 0,63 mm = 1 % de la largeur
  function plisUneFois(l) {
    const P = ([x, y]) => [x, y * 1.4], T = l.map(d => { if (!d || !Array.isArray(d.bouts)) return null; const t = d.bouts.map(P); return { mm: +d.mm || 0, t, m: P([d.x, d.y]), long: Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]) }; });
    return l.filter((d, i) => !T[i] || !T.some((o, k) => o && k !== i && (o.mm > T[i].mm || (o.mm === T[i].mm && k < i)) && memeTrait(T[i], o, DEUX_MM / 0.63)));
  }
  /* Chaque image est annoncée AVANT d'être montrée, la carte entière comprise (15/12/2026, mesuré en ligne après la mise en
     service : avec la carte entière envoyée d'abord puis nommée après, le pli léger du Gengar n'était plus vu, 0 fois sur 3 ;
     nommée avant, 6 fois sur 6, sans faux pli sur les 6 autres photos). */
  // La face lue par zones : null si la réponse n'a pas la forme attendue (la lecture habituelle prend alors le relais)
  /* Plusieurs photos de la même face (15/12/2026 : « dans l'idéal une personne est censée fournir plusieurs photos
     pour une vraie analyse »). Chaque photo est comptée seule, avec la même demande, puis les comptes sont réunis par une
     règle fixe : ce qui est vu sur une photo existe (un pli ne se voit souvent que sous une lumière de côté), donc on garde
     le pire de chaque zone. Deux défauts de surface à moins de 10 % l'un de l'autre sont le même défaut : on garde le plus
     grand. Une zone cachée sur une photo (-1) prend la valeur d'une photo où elle se voit.
     Mesuré sur un vrai Aquali plié : photo de face seule 6, photo éclairée de côté seule 3, les deux réunies 2 (deux plis). */
  /* Les plis de plusieurs photos (31/12/2026, Lugia plié : 2 plis, 6 comptés). Un long pli est pointé tantôt en haut, tantôt au
     milieu : sa place est donc mesurée d'un trait à l'autre (zonesEcart). Sans les deux bouts, c'est le même pli si les deux
     longueurs mises bout à bout peuvent se toucher. Sur UNE photo, deux plis écrits sont deux plis. D'une photo à l'autre, chaque
     pli n'en rejoint qu'un, le plus proche d'abord. */
  function plisUnir(listes) {
    const n = v => isFinite(+v) ? +v : 0, out = [];
    for (const l of listes) {
      const N = (Array.isArray(l) ? l : []).filter(d => d && typeof d === 'object' && n(d.mm) > 0), P = [], a = new Set(), b = new Set();
      N.forEach((d, i) => out.forEach((o, k) => { const e = zonesEcart(d, o); if (e < (d.bouts && o.bouts ? 10 : Math.max(10, (n(d.mm) + n(o.mm)) / 1.26))) P.push([e, i, k]); })); // 1,26 : 2 fois 0,63 mm, soit 1 % de la largeur
      P.sort((x, y) => x[0] - y[0]).forEach(([, i, k]) => { if (a.has(i) || b.has(k)) return; a.add(i); b.add(k); if (n(N[i].mm) > n(out[k].mm)) out[k] = N[i]; });
      N.forEach((d, i) => { if (!a.has(i)) out.push(d); });
    }
    return out;
  }
  function zonesUnir(liste) {
    const L = (liste || []).filter(c => c && typeof c === 'object' && c.visible !== false && c.coins_blanc_mm && c.bords_points);
    // plisSeuls : photo floue à côté d'une nette (annonce-etat.js) : elle montre un pli, elle ne juge ni coins, ni bords, ni surface
    const N = L.filter(c => !c.plisSeuls);
    if (L.length < 2 || !N.length) return N[0] || (liste || []).find(c => c && !c.plisSeuls) || null;
    const num = v => isFinite(+v) ? +v : 0, pire = vs => { const v = vs.map(num), ok = v.filter(x => x >= 0); return ok.length ? Math.max(...ok) : -1; };
    const obj = (k, cles) => { const o = {}; cles.forEach(z => { o[z] = pire(N.map(c => (c[k] || {})[z])); }); return o; };
    const pres = zonesPres;
    const uns = k => { const out = []; N.forEach(c => (Array.isArray(c[k]) ? c[k] : []).forEach(d => { if (!d || typeof d !== 'object') return; const i = out.findIndex(o => pres(o, d)); if (i < 0) out.push(d); else if (num(d.mm) > num(out[i].mm)) out[i] = d; })); return out; };
    const B = ['gauche_haut', 'gauche_bas', 'droit_haut', 'droit_bas', 'haut', 'bas'], plis = plisUnir(L.map(c => c.plis));
    // pour chaque morceau de bord, la photo qui y compte le plus : elle donne la place du défaut
    const P = Object.fromEntries(B.map(z => [z, N.filter(c => casesDe((c.bords_case || {})[z]).length).sort((a, b) => num((b.bords_continu_mm || {})[z]) * 100 + num((b.bords_points || {})[z]) - num((a.bords_continu_mm || {})[z]) * 100 - num((a.bords_points || {})[z]))[0] || {}]));
    const dits = k => { const o = Object.assign({}, ...N.map(c => c[k])); return Object.keys(o).length ? { [k]: o } : {}; }; // ce qui a été écarté ou écrit, gardé tel quel
    const u = { visible: true, coins_blanc_mm: obj('coins_blanc_mm', ['hg', 'hd', 'bg', 'bd']), coins_arrondis: [...new Set(N.flatMap(c => Array.isArray(c.coins_arrondis) ? c.coins_arrondis.map(S2) : []))], coins_abimes: [...new Set(N.flatMap(c => Array.isArray(c.coins_abimes) ? c.coins_abimes.map(S2) : []))],
      bords_points: obj('bords_points', B), bords_continu_mm: obj('bords_continu_mm', B), bords_eclats: [...new Set(N.flatMap(c => Array.isArray(c.bords_eclats) ? c.bords_eclats.map(S2) : []))], degats: N.flatMap(c => Array.isArray(c.degats) ? c.degats : []).filter((d, i, a) => d && typeof d === 'object' && a.findIndex(o => o && S2(o.quoi) === S2(d.quoi) && pres(o, d)) === i), plis,
      bords_case: Object.fromEntries(B.map(z => [z, casesDe((P[z].bords_case || {})[z] || [])])), bords_ou: Object.fromEntries(B.filter(z => (P[z].bords_ou || {})[z]).map(z => [z, P[z].bords_ou[z]])), ...dits('bords_vus'), ...dits('imprime'),
      // un trait dit « poil » sur une photo et « pli » sur une autre, au même endroit : le pli reste, le poil ne compte pas deux fois
      poils: uns('poils').filter(d => !plis.some(q => pres(q, d))), rayures: uns('rayures'), vues: uns('vues'), taches: uns('taches'),
      frottements_pct: pire(N.map(c => c.frottements_pct)), photos: L.length };
    /* Un coin blanchi n'est pas compté une 2e fois sur les bords qui le touchent (31/12/2026, Munch : 0,5 mm sur un coin, relu
       « 1 mm de trait blanc » au bout du bord, faisait tomber la carte de 7-8 à 5-6). Seulement une petite marque, dans la seule
       case du bout de ce bord ; plus longue ou ailleurs, elle reste un défaut du bord. Les bords lus à part commencent après le coin :
       rien à enlever, et ce qu'ils ont compté sur ce bord reste (r). */
    const r = N.find(c => c.bords_ou);
    Object.entries({ gauche_haut: { 1: 'hg' }, gauche_bas: { 5: 'bg' }, droit_haut: { 1: 'hd' }, droit_bas: { 5: 'bd' }, haut: { 1: 'hg', 5: 'hd' }, bas: { 1: 'bg', 5: 'bd' } }).forEach(([z, bout]) => {
      const l = u.bords_case[z], coin = !P[z].bords_ou && l.length === 1 && bout[l[0]];
      if (coin && u.coins_blanc_mm[coin] > 0 && u.bords_points[z] >= 0 && u.bords_points[z] <= 2 && u.bords_continu_mm[z] >= 0 && u.bords_continu_mm[z] <= 1.5 && !u.bords_eclats.includes(z)) {
        const de = k => ((r || {})[k] || {})[z], ou = de('bords_ou'); u.bords_points[z] = Math.max(0, num(de('bords_points'))); u.bords_continu_mm[z] = Math.max(0, num(de('bords_continu_mm'))); u.bords_case[z] = casesDe(de('bords_case') || []); if (ou) u.bords_ou[z] = ou;
      }
    });
    return u;
  }
  /* Rayures d'une annonce eBay, surface agrandie par morceaux (24/12/2026, le Tortank : « un œil humain verrait
     toujours si c'est une rayure ? », puis « c'est full rayure partout »). La surface partait sans agrandissement et la demande
     faisait compter : sur un holo couvert de rayures, 2 ou 3 au hasard, donc une note qui bougeait. Ici, 6 morceaux agrandis et
     trois réponses possibles par morceau. Mesuré avec ce texte sur 8 photos lues 3 fois : 47 morceaux sur 48 identiques, Tortank
     « partout » 3 fois sur 3, aucune rayure sur le Munch. Ne pas retoucher le texte sans remesurer. */
  const SURF_SCHEMA = obj({ morceaux: { type: 'array', items: obj({ n: { type: 'number' }, vu: { type: 'string' }, rayures: { type: 'string', enum: ['aucune', 'isolees', 'partout'] }, pli: { type: 'boolean' }, traits: { type: 'array', items: obj({ x1: { type: 'number' }, y1: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' } }) } }) } });
  const SURF_PROMPT = side => `Voici le ${side === 'verso' ? 'verso' : 'recto'} d'une carte à collectionner, découpé en 6 morceaux agrandis qui se recouvrent un peu : 1 haut gauche, 2 haut droite, 3 milieu gauche, 4 milieu droite, 5 bas gauche, 6 bas droite. Cherche seulement les rayures de la surface.
Une rayure est un trait fin, clair ou brillant, qui passe par-dessus le dessin sans en suivre les lignes. Ne sont pas des rayures : les traits du dessin ou de l'illustration, le motif régulier de l'holo, les étoiles et points brillants imprimés, le grain de la photo, un reflet large, l'usure blanche du bord.
Pour chaque morceau, regarde-le en entier, surtout les zones sombres et l'holo, puis donne :
- "vu" : ce que tu vois sur la surface, en 12 mots au plus ;
- "rayures" : "aucune", "isolees" (1 à 3 traits que l'on peut montrer un par un) ou "partout" (beaucoup de fines rayures qui se croisent ou couvrent une zone, trop nombreuses pour être comptées) ;
- "pli" : true si une ligne de pliure traverse le morceau, sinon false ;
- "traits" : les rayures à montrer du doigt, les plus visibles d'abord, 3 au plus, aussi quand il y en a "partout" ; [] seulement si "rayures" vaut "aucune". Pour chacune, ses deux bouts en pixels dans l'image du morceau (760 de large, bandeau du haut compris) : {"x1":0,"y1":0,"x2":0,"y2":0}.
Réponds uniquement avec un objet JSON, sans texte autour :
{"morceaux":[{"n":1,"vu":"","rayures":"aucune","pli":false,"traits":[]}]}`;
  const SURF_L = 0.54, SURF_H = 0.37; // un morceau, en part de la carte
  async function surfaceLire(im, L, side) {
    const W = im.naturalWidth, H = im.naturalHeight, x = L[0] / 100 * W, y = L[4] / 100 * H, w = (L[3] - L[0]) / 100 * W, h = (L[7] - L[4]) / 100 * H, tw = w * SURF_L, th = h * SURF_H;
    const ims = [0, 1, 2, 3, 4, 5].map(i => {
      const c = document.createElement('canvas'); c.width = 760; c.height = Math.round(760 * th / tw) + 44; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = 'bold 30px sans-serif'; g.fillText('MORCEAU ' + (i + 1), 8, 33); g.imageSmoothingQuality = 'high';
      g.drawImage(im, x + (i % 2) * (w - tw), y + (i >> 1) * (h - th) / 2, tw, th, 0, 44, 760, c.height - 44); return c.toDataURL('image/jpeg', 0.9);
    });
    const j = await askClaude(iaAuth(), SURF_PROMPT(side), 1200, ims[0], ims.slice(1).map(jpegBlock), SURF_SCHEMA);
    const m = [1, 2, 3, 4, 5, 6].map(n => (Array.isArray(j.morceaux) ? j.morceaux : []).find(t => t && +t.n === n));
    if (!m.every(t => t && ['aucune', 'isolees', 'partout'].includes(t.rayures))) return null;
    // Les traits, du pixel de l'image envoyée à la part du morceau : milieu (x, y) et longueur (l, en part de la largeur)
    const ht = Math.round(760 * th / tw);
    m.forEach(t => { t.traits = (Array.isArray(t.traits) ? t.traits : []).map(q => ({ x: (+q.x1 + +q.x2) / 1520, y: ((+q.y1 + +q.y2) / 2 - 44) / ht, l: Math.hypot(q.x2 - q.x1, q.y2 - q.y1) / 760 })).filter(q => q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1 && q.l > 0); });
    return m;
  }
  const SURF_TXT = {
    partout: ['beaucoup de fines rayures', 'many fine scratches', 'molti graffi sottili', 'muchos arañazos finos', 'viele feine Kratzer'],
    isolees: ['rayure isolée', 'isolated scratch', 'graffio isolato', 'arañazo aislado', 'einzelner Kratzer'],
    doute: ['rayure possible, à vérifier', 'possible scratch, to check', 'possibile graffio, da verificare', 'posible arañazo, por comprobar', 'möglicher Kratzer, zu prüfen'],
  };
  /* Des morceaux à la note, par une règle fixe (24/12/2026, calée sur la grille Beckett : 7 = quelques rayures légères, 6 = rayures légères, 5 = brillant entamé, 4 = frottements) :
     « partout » sur 2 morceaux ou plus = 4, sur un seul = 5 ; rayures isolées sur 4 morceaux ou plus = 6, sur 2 ou 3 = 7 ; sur un seul
     morceau, « à vérifier » sans baisser la note (un dessin imprimé pris pour une rayure, Noctali). Sur un morceau plié, le trait
     est le pli, déjà compté. Ne remonte jamais une note : le pire des deux avis reste. */
  // Les rayures du morceau i, en % de la photo : milieu (x, y) et longueur (l, en % de sa largeur)
  const surfPlace = (m, i, L) => { const w = L[3] - L[0], h = L[7] - L[4]; return (m[i].traits || []).map(q => ({ x: L[0] + w * ((i % 2) * (1 - SURF_L) + q.x * SURF_L), y: L[4] + h * ((i >> 1) * (1 - SURF_H) / 2 + q.y * SURF_H), l: q.l * SURF_L * w })); };
  function surfacePoser(j, m, L) {
    if (!j || j.visible === false || !m) return j;
    if (j.zones_lues) j.zones_lues.morceaux = m; // relue si la comparaison des deux faces change un pli (deuxFaces)
    const plie = S2(j.plis) && S2(j.plis) !== 'aucun', T = m.map((t, i) => ({ i, r: t.rayures })).filter((t, k) => t.r !== 'aucune' && !(t.r === 'isolees' && plie && m[k].pli));
    if (!T.length) return j;
    const nP = T.filter(t => t.r === 'partout').length, cap = nP > 1 ? 4 : nP ? 5 : T.length >= 4 ? 6 : T.length > 1 ? 7 : 10;
    const lab = { 4: 'eraflures', 5: 'rayures', 6: 'une_rayure', 7: 'usure_legere' }[cap], v = j.plaf_vote, avant = v && v.lab && v.caps && v.lab.surface_niveau === S2(j.surface_niveau) ? +v.caps.surface_niveau : PSA_PLAF.surface_niveau[S2(j.surface_niveau)] || 10;
    // Sous-note de surface façon Beckett (annonce-etat.js) : 7 = quelques rayures légères, 6 = rayures légères, 5 = brillant entamé, 4 = beaucoup de brillant perdu
    j.surface_lue = { avant, note: nP > 1 ? 4.5 : nP ? 5.5 : T.length >= 4 ? 6 : T.length > 1 ? 7 : 10 };
    if (cap < avant) {
      j.surface_niveau = lab; if (v && v.caps && v.lab) { v.caps.surface_niveau = cap; v.lab.surface_niveau = lab; }
      if (j.notes) j.notes.surface = Math.min(+j.notes.surface || 5, cap < 6 ? 2 : 3);
      const E = ['MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'], e = { 4: 'PL', 5: 'LP', 6: 'GD', 7: 'EX' }[cap]; if (E.indexOf(S2(j.etat)) < E.indexOf(e)) j.etat = e; // même échelle que zonesVersJ
    }
    if (nP > 1) j.raye_partout = true;
    /* Les repères, à la place des rayures pointées au jugé par la première lecture : chacun entoure une vraie rayure. Rayures isolées :
       la plus visible de chaque morceau, 3 au plus. Partout : une seule zone, la plus rayée. Endroit non donné : aucun repère. */
    const w = L[3] - L[0], h = L[7] - L[4], ray = z => z && z.critere === 'surface' && (z.type === 'ray' || !z.type && /ray|griff|trait/i.test(String(z.quoi && z.quoi.fr || z.quoi || '')) && !/\bpli/i.test(String(z.quoi && z.quoi.fr || z.quoi || '')));
    const place = i => surfPlace(m, i, L);
    const long = l => l.reduce((t, q) => t + q.l, 0), loin = (q, l) => l.reduce((t, p) => t + Math.hypot(p.x - q.x, p.y - q.y), 0);
    let vus;
    if (nP) {
      const l = T.filter(t => t.r === 'partout').map(t => place(t.i)).sort((a, b) => long(b) - long(a))[0];
      const c = l.slice().sort((a, b) => loin(a, l) - loin(b, l))[0]; // la rayure la plus entourée d'autres
      vus = c ? [{ x: c.x, y: c.y, r: 0.16 * w }] : [];
    } else vus = T.map(t => place(t.i)[0]).filter(Boolean).map(q => ({ x: q.x, y: q.y, r: q.l / 2 + 0.03 * w })) // 3 % de la carte : l'écart mesuré entre deux lectures
      .filter((q, i, l) => !l.slice(0, i).some(p => Math.abs(p.x - q.x) < 0.06 * w && Math.abs(p.y - q.y) < 0.06 * h)).slice(0, 3); // les morceaux se chevauchent
    const k = cap === 10 ? 'doute' : nP ? 'partout' : 'isolees'; if (k === 'doute') j.raye_doute = true;
    // Le cercle vaut la moitié de la vignette, ou 80 % (« cas ») pour une grande zone
    const reperes = vus.map(q => ({ critere: 'surface', type: k === 'doute' ? 'doute' : 'ray', x: q.x, y: q.y, ...(q.r > 0.08 * w ? { cas: true, taille: q.r / 0.8 } : { taille: 2 * q.r }), quoi: Object.fromEntries(Z_LG.map((lg, l) => [lg, SURF_TXT[k][l]])) }));
    j.zones = [...reperes, ...(Array.isArray(j.zones) ? j.zones : []).filter(z => !ray(z))];
    return j;
  }
  // lum : les autres photos de cette face, déjà posées à la même place que la première (lumiere.js) : 2 au plus, et { zooms } : la
  // même carte avec ses zooms posés dessus (zooms.js couches), 2 au plus.
  // surfP : la surface lue par morceaux (annonce eBay) ; ses rayures remplacent alors celles comptées ici sur la même photo
  // plP : les images de la première photo ; bP : ses bords lus à part (bords30Lire), à la place de ceux comptés ici
  // base : la première lecture de cette face, gardée (ses comptes et son cadre, 1/1/2027) : seules les photos en plus sont lues. L'une
  // d'elles pas lue est alors une erreur : la personne l'a payée, et son résultat d'avant reste.
  async function zonesLire(im, url, L, side, carte, lum, offP, surfP, plP, bP, base) {
    const lire = async pl => { const p = await pl; return { p, z: zonesPlacer(await askClaude(iaAuth(), ZONES_PROMPT(side, p) + (carte ? '\n' + carte : ''), 1024, p.url, p.extra, null, 'La carte entière :'), p) }; };
    const autres = lum.slice(0, 4).map(u => (u.zooms ? lire(zonesPlanches(im, L, { url, zooms: u.zooms })) : loadImg(u.url || u).then(i => lire(zonesPlanches(i, L, { url: u.url || u })))).then(r => r.z && u.plis ? Object.assign(r.z, { plisSeuls: true }) : r.z));
    const imprime = async () => { const off = side === 'recto' && offP ? await offP : null; return off ? bordsImprimes(off) : null; };
    if (base) {
      const plus = await Promise.all(autres), imp = await imprime(); if (!plus.every(c => c && c.visible !== false && zonesComptes(c))) throw new Error('json');
      return zonesVersJ(zonesComptes(zonesUnir([base.comptes, ...plus.map(c => zonesSansImprime(c, imp))])), side, base.box);
    }
    const [[un, ...plus], surf, b] = await Promise.all([Promise.all([lire(plP), ...autres.map(p => p.catch(() => null))]), surfP, bP]), bords = bordsVus(b, un.z);
    if (surf && un.z && typeof un.z === 'object') { un.z.vues = un.z.rayures; un.z.rayures = []; } // « vues » : elles ne comptent plus, mais servent encore à comparer les deux faces (deuxFaces)
    const imp = await imprime();
    // le blanc déjà imprimé s'enlève photo par photo, avant de les réunir : les bords lus à part n'ont pas les mêmes cases
    const z = bords ? Object.assign({}, un.z, bords) : zonesSansImprime(un.z, imp);
    return zonesVersJ(zonesComptes(zonesUnir([z, ...plus.map(c => zonesSansImprime(c, imp))])), side, un.p.box);
  }
  /* Un pli se voit des deux côtés de la carte, une rayure d'un seul (31/12/2026). L'appli compare les deux faces, sans question de
     plus : un pli et un trait de l'autre face au même endroit, une fois la carte retournée, sont le même pli, même si la lecture a
     dit « rayure » de l'autre côté. Mesuré sur 28 cartes lues des deux côtés : deux « rayures » au même endroit ne font pas un pli
     (sur une carte très rayée, deux usures sans rapport se superposent), et un pli vu d'un seul côté reste un pli (4 cartes, l'autre
     photo ne le montre pas). Seulement les traits dont la lecture a donné les deux bouts. Le pli est entouré au même endroit sur
     les deux faces : il garde un seul numéro. l : [{ face, j, L }] ; renvoie la même liste, avec un nouveau j pour une face qui
     change (la réponse d'origine reste telle quelle : une nouvelle photo de l'autre face refait la comparaison). */
  const DEUX_MM = 2.5, DEUX = new WeakMap(); // écart permis entre les deux traits (25 traits lus deux fois sur la même photo : 21 à moins de 1 mm)
  function deuxFaces(l) {
    const R = (l || []).find(x => x && x.face === 'recto'), V = (l || []).find(x => x && x.face === 'verso'); if (!R || !V || !R.j || !V.j) return l;
    const L = String(R.L) + '|' + String(V.L); let d = DEUX.get(R.j);
    if (!d || d.v !== V.j || d.L !== L) DEUX.set(R.j, d = { v: V.j, L, j: deuxCompare(R, V) });
    return l.map(x => x === R && d.j[0] ? Object.assign({}, x, { j: d.j[0] }) : x === V && d.j[1] ? Object.assign({}, x, { j: d.j[1] }) : x);
  }
  const carteMm = (L, [x, y]) => [(x - L[0]) / (L[3] - L[0]) * 63, (y - L[4]) / (L[7] - L[4]) * 88]; // place en % de la photo -> mm sur la carte
  // Les traits d'une face, en mm sur la carte vue de l'avant (l'arrière est retourné)
  function deuxTraits({ face, j, L }) {
    const q = j.visible === false ? null : j.zones_lues, c = q && q.comptes, b = q && q.box; if (!c || !Array.isArray(b) || !Array.isArray(L) || L.length !== 8 || !(L[3] > L[0] && L[7] > L[4])) return [];
    const mm = p => { const [x, y] = carteMm(L, [b[0] + p[0] * b[2] / 100, b[1] + p[1] * b[3] / 100]); return [face === 'verso' ? 63 - x : x, y]; };
    return ['plis', 'rayures', 'vues'].flatMap(k => (Array.isArray(c[k]) ? c[k] : []).filter(d => d && Array.isArray(d.bouts) && (k !== 'plis' || +d.mm > 0)).map(d => {
      const t = d.bouts.map(mm), [a, z] = t; return { face, d, pli: k === 'plis', t, m: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], long: Math.hypot(z[0] - a[0], z[1] - a[1]) };
    }));
  }
  function deuxCompare(R, V) {
    const B = deuxTraits(V), G = []; // G : un groupe de traits par pli
    deuxTraits(R).forEach(s => B.forEach(t => {
      if ((!s.pli && !t.pli) || !memeTrait(s, t, DEUX_MM)) return;
      const g = G.filter(x => x.includes(s) || x.includes(t)); g.forEach(x => G.splice(G.indexOf(x), 1)); G.push([...new Set([s, t, ...g.flat()])]);
    }));
    return [R, V].map(F => {
      const plis = G.map(g => {
        const l = g.slice().sort((s, t) => t.long - s.long), ici = l.filter(t => t.face === F.face), t = ici[0], autre = l.find(t => t.face !== F.face), k = versTrait((t.long <= autre.long ? t : autre).m, t.t).k, [a, z] = t.d.bouts;
        const mm = Math.round(Math.max(...l.map(s => Math.max(s.long, s.pli ? +s.d.mm : 0))) * 10) / 10; // un seul pli : la même longueur des deux côtés, la plus grande vue
        // Déjà un pli, entouré au même endroit sur les deux faces (à 15 % près, comme les numéros de defauts.js) : rien à changer
        if (ici.length === 1 && t.pli && pliNet(+t.d.mm) === pliNet(mm) && Math.abs(t.m[0] - autre.m[0]) <= 0.15 * 63 && Math.abs(t.m[1] - autre.m[1]) <= 0.15 * 88) return null;
        return { ici: ici.map(s => s.d), pli: Object.assign({}, t.d, { mm, x: a[0] + k * (z[0] - a[0]), y: a[1] + k * (z[1] - a[1]), deux: true }) };
      }).filter(Boolean);
      return plis.length ? deuxRefaire(F, plis) : null;
    });
  }
  // La face refaite avec ses plis reconnus : la même suite que sa lecture, des comptes à la note
  function deuxRefaire({ face, j, L }, plis) {
    const q = j.zones_lues, b = q.box, c = Object.assign({}, q.comptes), pris = plis.flatMap(p => p.ici), photo = ([x, y]) => [b[0] + x * b[2] / 100, b[1] + y * b[3] / 100];
    ['plis', 'rayures', 'vues'].forEach(k => { if (Array.isArray(c[k])) c[k] = c[k].filter(d => !pris.includes(d)); });
    c.plis = (c.plis || []).slice();
    plis.forEach(({ pli }) => { const i = c.plis.findIndex(o => zonesPres(o, pli)); if (i < 0) c.plis.push(pli); else if (pli.mm > +c.plis[i].mm) c.plis[i] = pli; }); // une ligne et ses branches : un seul pli
    // Annonce : la rayure isolée d'un morceau agrandi, posée sur ce pli, est ce pli (surfacePoser)
    const sur = d => plis.some(p => versTrait(carteMm(L, [d.x, d.y]), p.pli.bouts.map(e => carteMm(L, photo(e)))).d <= DEUX_MM), m = q.morceaux && q.morceaux.map((t, i) => surfPlace(q.morceaux, i, L).some(sur) ? Object.assign({}, t, { pli: true }) : t);
    const n = psaPlafond(surfacePoser(zonesVersJ(zonesComptes(c), face, b), m, L), face); if (j.gros_plans) n.gros_plans = j.gros_plans;
    // Les défauts gardent leur rang : les corrections de la personne y sont attachées (defauts.js)
    const reste = n.zones, place = z => { const p = plis.find(p => p.ici.some(d => { const [x, y] = photo([d.x, d.y]); return z.critere === 'surface' && Math.hypot(x - z.x, y - z.y) < 0.01; })); return p ? photo([p.pli.x, p.pli.y]) : [z.x, z.y]; };
    const rang = (Array.isArray(j.zones) ? j.zones : []).map(z => { const [x, y] = place(z), i = reste.findIndex(o => o.critere === z.critere && Math.hypot(o.x - x, o.y - y) < 0.01); return i < 0 ? null : reste.splice(i, 1)[0]; }).filter(Boolean);
    n.zones = [...rang, ...reste]; return n;
  }
  /* La face relue sans les défauts retirés par le propriétaire (31/12/2026, Pikachu Star : le coin « très abîmé » retiré, la note
     restait celle de ce coin, parce qu'il restait un point blanc sur un autre). Les défauts retirés (« ote », pris dans j.zones) sont
     enlevés des comptes, puis la même suite que la lecture, des comptes à la note. null : lecture sans comptes, ou dont les comptes
     ne redonnent pas les niveaux (règles changées depuis) ; defauts.js garde alors son calcul par partie entière. */
  function sansDefauts(j, face, ote) {
    const q = j && j.zones_lues, b = q && q.box, c0 = q && q.comptes; if (!c0 || !Array.isArray(b) || q.morceaux || !Array.isArray(j.zones)) return null;
    const refaire = c => { const z = zonesComptes(c), n = z && zonesVersJ(z, face, b); return n && n.visible !== false ? psaPlafond(n, face) : null; };
    const NIV = ['coins_niveau', 'bords_niveau', 'surface_niveau', 'plis', 'taches', 'degats'], avant = refaire(c0);
    if (!avant || NIV.some(k => S2(avant[k]) !== S2(j[k]))) return null;
    const c = JSON.parse(JSON.stringify(c0)), sauf = (k, v) => { if (Array.isArray(c[k])) c[k] = c[k].filter(x => S2(x) !== v); };
    const coin = k => { c.coins_blanc_mm[k] = 0; sauf('coins_arrondis', k); sauf('coins_abimes', k); };
    const bord = k => { c.bords_points[k] = 0; if (c.bords_continu_mm) c.bords_continu_mm[k] = 0; if (c.bords_case) c.bords_case[k] = []; if (c.bords_ou) delete c.bords_ou[k]; sauf('bords_eclats', k); };
    const SURF = { degat: ['degats'], pli: ['plis'], ray: ['rayures'], tache: ['taches'], doute: ['taches', 'poils'] }, vu = v => +v > 0;
    for (const z of ote) {
      const x = (z.x - b[0]) / b[2] * 100, y = (z.y - b[1]) / b[3] * 100; // place sur la carte découpée, comme dans les comptes
      if (z.critere === 'coins') coin((y < 50 ? 'h' : 'b') + (x < 50 ? 'g' : 'd'));
      else if (z.critere === 'bords') { const h = Math.min(y, 100 - y), v = Math.min(x, 100 - x); bord(h < v ? (y < 50 ? 'haut' : 'bas') : (x < 50 ? 'gauche' : 'droit') + (y < 50 ? '_haut' : '_bas')); }
      else { // le plus proche de la même sorte, à 0,5 % près
        const l = (SURF[z.type] || []).flatMap(k => (Array.isArray(c[k]) ? c[k] : []).map(d => ({ k, d, e: Math.hypot(d.x - x, d.y - y) }))).filter(o => o.e < 0.5).sort((m, n) => m.e - n.e)[0];
        if (!l) return null; c[l.k] = c[l.k].filter(d => d !== l.d);
      }
    }
    // Tous les défauts montrés d'une partie sont retirés : la partie entière est nette (8 repères au plus sont montrés)
    const vide = k => { const l = j.zones.filter(z => z && z.critere === k); return l.length > 0 && l.every(z => ote.includes(z)); };
    if (vide('coins')) Object.keys(c.coins_blanc_mm).forEach(k => { if (vu(c.coins_blanc_mm[k]) || (c.coins_arrondis || []).includes(k) || (c.coins_abimes || []).includes(k)) coin(k); });
    if (vide('bords')) Object.keys(c.bords_points).forEach(k => { if (+c.bords_points[k] >= 0) bord(k); });
    if (vide('surface')) { ['degats', 'plis', 'rayures', 'taches', 'poils'].forEach(k => { c[k] = []; }); c.frottements_pct = 0; }
    return refaire(c);
  }
  // Gros plans des 4 coins (carte trouvée et remise droite sur l'appareil, en pleine résolution) : l'IA voit les petits plis
  // L : contours validés sur la page Centrage (en % de l'image, comme CTR.L). Ils servent quand la carte n'est pas trouvée
  // toute seule (dos bleu sur fond sombre, par exemple) : sans eux, pas de gros plans, et les points blancs passent inaperçus.
  // Cadrage serré sur la pointe (28/11/2026 ; avant : 28 % du petit côté, sans fond autour) : 17 % du petit côté de la carte
  // (environ 11 mm) plus un peu de fond à l'extérieur, pour voir le blanchiment et l'effilochage même si un trait est posé un
  // peu à l'intérieur du bord. 640 px de côté (agrandi 3 fois au plus : une photo floue ne gagne rien au-delà).
  function cornerCrops(st, x0, y0, w, h) {
    const W = st.naturalWidth || st.width, H = st.naturalHeight || st.height;
    const c = Math.round(Math.min(w, h) * 0.17), m = Math.round(c * 0.2), s = c + m; if (c < 40) return null;
    return [[x0 - m, y0 - m], [x0 + w - c, y0 - m], [x0 + w - c, y0 + h - c], [x0 - m, y0 + h - c]].map(([x, y]) => {
      x = Math.max(0, Math.min(W - s, x)); y = Math.max(0, Math.min(H - s, y));
      const z = document.createElement('canvas'), n = Math.min(640, Math.round(s * 3)); z.width = n; z.height = n;
      const g = z.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(st, x, y, s, s, 0, 0, n, n); return z.toDataURL('image/jpeg', 0.9); });
  }
  // La face envoyée à l'Analyse complète : recadrée sur les contours validés, avec une marge pour garder les bords en entier,
  // jusqu'à 2 576 px de côté et 3,75 Mpx. C'est la taille la plus fine que lisent Sonnet 5.5 et Haiku 5.5 (mesuré le 28/11/2026 :
  // 4 777 jetons pour une image de 1 844 × 2 576) ; au-delà, l'API réduirait l'image elle-même.
  // Renvoie { url, box } : box = [x, y, largeur, hauteur] de la zone envoyée, en % de la photo.
  // max : côté, pixels et signes au plus (les photos « sous la lumière » partent plus petites, voir lumBlocs)
  function faceJpeg(src, L, max) {
    const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, M = Object.assign({ cote: 2576, px: 3750000, signes: 3800000 }, max);
    let x = 0, y = 0, w = W, h = H;
    if (Array.isArray(L) && L.length === 8 && L.every(v => isFinite(v)) && L[3] - L[0] > 20 && L[7] - L[4] > 20) {
      const m = 0.03 * Math.max((L[3] - L[0]) / 100 * W, (L[7] - L[4]) / 100 * H);
      x = Math.max(0, L[0] / 100 * W - m); y = Math.max(0, L[4] / 100 * H - m);
      w = Math.min(W, L[3] / 100 * W + m) - x; h = Math.min(H, L[7] / 100 * H + m) - y;
    }
    // Au plus 3,8 millions de signes (environ 2,8 Mo) : avec les gros plans, la demande reste sous la limite du relais (6 Mo)
    let k = Math.min(1, M.cote / Math.max(w, h), Math.sqrt(M.px / (w * h))), out = '', ku = k;
    for (let i = 0; i < 4 && (!out || out.length > M.signes); i++) {
      ku = k; const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      cv.getContext('2d').drawImage(src, x, y, w, h, 0, 0, cv.width, cv.height);
      out = cv.toDataURL('image/jpeg', [0.9, 0.82, 0.75, 0.75][i]); if (i >= 2) k *= 0.8;
    }
    // k : échelle de l'image envoyée par rapport à la photo (1 = pixels d'origine)
    return { url: out, box: [x / W * 100, y / H * 100, w / W * 100, h / H * 100], k: ku };
  }
  // Positions des défauts données par l'IA en % de l'image envoyée, remises en % de la photo entière (celle qu'affiche l'appli)
  function zonesPhoto(j, box) {
    if (!j || !Array.isArray(j.zones) || !box) return j;
    const [bx, by, bw, bh] = box, n = v => v !== null && v !== '' && isFinite(+v);
    j.zones = j.zones.map(z => z && typeof z === 'object' && n(z.x) && n(z.y)
      ? Object.assign({}, z, { x: bx + +z.x * bw / 100, y: by + +z.y * bh / 100 }, n(z.taille) ? { taille: +z.taille * bw / 100 } : {}) : z);
    return j;
  }
  /* Plis et rayures trouvés en comparant la face à l'image officielle (traits.js, 13/12/2026) : un programme fixe repère les
     traits absents de l'officielle, puis l'IA classe chacun (pli, rayure, dessin, autre) en le voyant à côté de la même zone de
     l'officielle, sans pouvoir répondre « à vérifier ». Un pli ou une rayure ainsi confirmé compte dans la note : c'est ce qui
     rend la note constante (le Gengar plié sortait PSA 7-9, le pli toujours classé « à vérifier »). j est la lecture de la face,
     zones déjà en % de la photo entière ; elle est complétée ici. Renvoie { n, cats } ou null (pas d'officielle, CORS refusé…). */
  const COUPEE_TXT = {
    fr: 'On ne voit pas toute la carte : refais la photo avec ses 4 bords et ses 4 coins.',
    en: 'The whole card isn’t visible: take the photo again with all 4 edges and 4 corners.',
    it: 'Non si vede tutta la carta: rifai la foto con i 4 bordi e i 4 angoli.',
    es: 'No se ve toda la carta: vuelve a hacer la foto con sus 4 bordes y sus 4 esquinas.',
    de: 'Die Karte ist nicht ganz zu sehen: mach das Foto neu, mit allen 4 Rändern und 4 Ecken.',
  };
  const TRAIT_TXT = {
    pli: { fr: 'pli léger, vu en comparant avec l’image officielle', en: 'light crease, found by comparing with the official image', it: 'piega leggera, vista confrontando con l’immagine ufficiale', es: 'pliegue leve, visto al comparar con la imagen oficial', de: 'leichter Knick, beim Vergleich mit dem offiziellen Bild gefunden' },
    rayure: { fr: 'rayure, vue en comparant avec l’image officielle', en: 'scratch, found by comparing with the official image', it: 'graffio, visto confrontando con l’immagine ufficiale', es: 'rayado, visto al comparar con la imagen oficial', de: 'Kratzer, beim Vergleich mit dem offiziellen Bild gefunden' },
    cheveu: { fr: 'on dirait un poil ou une rayure : à confirmer avec d’autres angles', en: 'looks like a hair or a scratch: to confirm from other angles', it: 'sembra un pelo o un graffio: da confermare con altre angolazioni', es: 'parece un pelo o un rayado: a confirmar con otros ángulos', de: 'sieht aus wie ein Haar oder ein Kratzer: aus anderen Winkeln prüfen' },
    doigt: { fr: 'un doigt sur un bord (vu en comparant avec l’image officielle)', en: 'a finger on an edge (found by comparing with the official image)', it: 'un dito su un bordo (visto confrontando con l’immagine ufficiale)', es: 'un dedo en un borde (visto al comparar con la imagen oficial)', de: 'ein Finger am Rand (beim Vergleich mit dem offiziellen Bild gefunden)' },
    court: { pli: { fr: 'pli léger', en: 'light crease', it: 'piega leggera', es: 'pliegue leve', de: 'leichter Knick' }, rayure: { fr: 'rayure', en: 'scratch', it: 'graffio', es: 'rayado', de: 'Kratzer' } },
  };
  // Lancée en même temps que la lecture de la face (elle ne l'attend pas) : la recherche des traits puis leur classement par l'IA
  // 1re partie, sans IA : l'image officielle posée sur la photo et les traits trouvés (null si la comparaison est impossible)
  const chargeOff = ref => new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = ref; });
  async function traitsChercher(im, L, offP) {
    try {
      if (!window.CallItTraits || !Array.isArray(L) || L.length !== 8) return null;
      const off = await offP; if (!off) return null;
      const Wp = im.naturalWidth || im.width, Hp = im.naturalHeight || im.height;
      return await CallItTraits.chercher(im, [L[0] / 100 * Wp, L[4] / 100 * Hp, (L[3] - L[0]) / 100 * Wp, (L[7] - L[4]) / 100 * Hp], off);
    } catch (e) { return null; } // comparaison impossible (image officielle refusée, CORS…) : la lecture reste celle de l'IA
  }
  // 2e partie : l'IA range chaque trait trouvé (pli, rayure, dessin…)
  async function traitsLancer(t) {
    try {
      if (!t) return null;
      if (!t.traits.length) return { t, cats: [] };
      const a = await askClaude(iaAuth(), CallItTraits.QUESTION + (CallItTraits.mesures ? CallItTraits.mesures(t.traits) : ''), 1024, t.planche, []);
      return { t, cats: (a && Array.isArray(a.zones) ? a.zones : []).map(z => ({ n: +z.n, cat: ['pli', 'rayure', 'dessin', 'cheveu', 'doigt', 'autre'].includes(S2(z.cat)) ? S2(z.cat) : 'autre' })) };
    } catch (e) { return null; }
  }
  // Complète la lecture j de la face (zones déjà en % de la photo entière) avec les plis et rayures confirmés
  function traitsAppliquer(j, L, res) {
    if (!res || !j || typeof j !== 'object') return null;
    const { t, cats } = res, lang = (typeof UI === 'string' && TRAIT_TXT.pli[UI]) ? UI : 'fr', vus = { pli: [], rayure: [] };
    // Règles fixes (13/12/2026 : « un pli a une forme régulière ou du moins continue », puis « c'est un poil ») : un
    // « pli » qui ondule, ou court et loin de tout bord, d'après les mesures du programme, compte comme un cheveu ou un poil
    for (const c of cats) { const tr = t.traits.find(x => x.n === c.n); if (c.cat === 'pli' && tr && CallItTraits.pliPossible && !CallItTraits.pliPossible(tr)) c.cat = 'cheveu'; if (tr && vus[c.cat]) vus[c.cat].push(tr); }
    const place = tr => ({ x: L[0] + tr.x * (L[3] - L[0]) / 100, y: L[4] + tr.y * (L[7] - L[4]) / 100, taille: Math.max(2, tr.l * (L[3] - L[0]) / 200) });
    const ajoute = cat => vus[cat].forEach(tr => {
      (j.defauts = Array.isArray(j.defauts) ? j.defauts : []).unshift(TRAIT_TXT[cat][lang]);
      (j.zones = Array.isArray(j.zones) ? j.zones : []).unshift({ critere: 'surface', ...place(tr), quoi: TRAIT_TXT.court[cat], officielle: 1 });
    });
    if (vus.pli.length) {
      if (['', 'aucun', 'doute'].includes(S2(j.plis))) j.plis = 'leger';
      j.plis_recherche = (S2(j.plis_recherche) + ' ' + TRAIT_TXT.pli[lang] + '.').trim();
      if (Array.isArray(j.defauts)) j.defauts = j.defauts.filter(d => !/(pli|crease|piega|pliegue|knick)[^.]*(vérifier|check|verific|prüfen)/i.test(S2(d))); // le « pli possible, à vérifier » est tranché
      ajoute('pli');
    }
    if (vus.rayure.length) {
      if (['', 'parfaite', 'usure_legere'].includes(S2(j.surface_niveau))) j.surface_niveau = vus.rayure.length > 1 ? 'rayures' : 'une_rayure';
      ajoute('rayure');
    }
    // Un cheveu ou une poussière s'enlève : pas un défaut, mais on le dit (« essuie et reprends la photo »)
    // Gardé aussi à part (place en % de la carte) pour l'avis du grader de l'écran (app/analyse.js, ctrGrader)
    const poils = cats.filter(c => c.cat === 'cheveu').map(c => t.traits.find(x => x.n === c.n)).filter(Boolean);
    if (poils.length) { (j.defauts = Array.isArray(j.defauts) ? j.defauts : []).push(TRAIT_TXT.cheveu[lang]); j.traits_poil = poils.map(tr => ({ x: tr.x, y: tr.y })); }
    // Un doigt sur le bord n'est pas un défaut, mais cache cette partie : dit dans « caches » (« à vérifier » côté bords)
    if (cats.some(c => c.cat === 'doigt') && !(Array.isArray(j.caches) && j.caches.some(c => /doigt|finger|dito|dedo|finger/i.test(S2(c))))) (j.caches = Array.isArray(j.caches) ? j.caches : []).push(TRAIT_TXT.doigt[lang]);
    if (Array.isArray(j.zones)) j.zones = j.zones.slice(0, 8);
    return { n: t.traits.length, cats: cats.map(c => c.n + ':' + c.cat), recalage: t.recalage };
  }
  /* Gros plans agrandis des moitiés haute et basse de la carte (dans ses contours). Sur la carte entière, l'IA rate souvent
     un pli léger d'une photo de groupe Facebook (environ 1 000 px) ; sur ces gros plans, elle le trouve (Gengar, 28/11/2026).
     Seulement s'ils agrandissent vraiment la carte par rapport à l'image entière (kFace : son échelle, de faceJpeg) : sur une
     photo de téléphone en haute résolution, la carte entière part déjà aussi fine, et les moitiés coûteraient sans rien montrer.
     place : signes encore libres sous la limite du relais (6 Mo), partagés entre les deux images. */
  const HALF_TXT = (side, i) => side === 'verso'
    ? `Gros plan agrandi de la moitié ${i ? 'basse' : 'haute'} du dos de la carte, pour chercher les plis et les rayures :`
    : i ? 'Gros plan agrandi de la moitié basse de la carte (zone de texte), pour chercher les plis et les rayures :'
      : 'Gros plan agrandi de la moitié haute de la carte (illustration), pour chercher les plis et les rayures :';
  function halfZooms(src, L, side, place, kFace) {
    const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, max = place / 2;
    if (!W || !H || max < 150000) return [];
    const box = Array.isArray(L) && L.length === 8 && L.every(v => isFinite(v)) && L[3] - L[0] > 20 && L[7] - L[4] > 20;
    const x = box ? L[0] / 100 * W : 0, y = box ? L[4] / 100 * H : 0, w = box ? (L[3] - L[0]) / 100 * W : W, h = box ? (L[7] - L[4]) / 100 * H : H;
    if (Math.min(2, 1600 / Math.max(w, h * 0.55)) < 1.15 * (kFace || 0)) return [];
    return [[0, 0.55], [0.5, 1]].flatMap(([a, b], i) => {
      const hh = h * (b - a); let k = Math.min(2, 1600 / Math.max(w, hh)), out = '';
      for (let n = 0; n < 4 && (!out || out.length > max); n++) {
        const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(hh * k));
        cv.getContext('2d').drawImage(src, x, y + h * a, w, hh, 0, 0, cv.width, cv.height);
        out = cv.toDataURL('image/jpeg', [0.9, 0.8, 0.7, 0.7][n]); if (n >= 2) k *= 0.8;
      }
      return out.length > max ? [] : [{ type: 'text', text: HALF_TXT(side, i) }, jpegBlock(out)];
    });
  }
  /* « Vérifier sous la lumière » (bêta, 28/11/2026) : deux photos de la même face sous une lampe posée sur le côté (lumière
     rasante), la carte retrouvée, remise droite et posée à la place de la carte de la photo à plat par lumiere.js. On les
     recadre exactement comme la face (mêmes contours, même marge) : l'IA compare zone par zone, et ses positions restent
     en % de la première photo. Plus petites que la face (1 600 px au plus) : elles servent au relief, pas aux détails fins. */
  const LUM_TXT = [
    'Photo sous la lampe n° 1 : la même face, éclairée par une lampe posée sur le côté, presque au ras de la table (lumière rasante), avec le même cadrage que la première photo :',
    'Photo sous la lampe n° 2 : la même face, la carte tournée d’un quart de tour sous la même lampe puis remise droite : la lumière arrive d’un autre côté. Même cadrage :',
  ];
  const BORDS_LUM2 = `Photos sous la lampe : en plus de la première photo, tu as deux photos de la même face sous une lampe posée sur le côté (lumière rasante), avec le même cadrage. Cette lumière fait ressortir le relief : un pli ou une bosse apparaît comme une ligne claire bordée d'ombre ; une rayure, même très fine, comme un trait clair, souvent droit, qui coupe le motif de l'holo ou de l'illustration. Un défaut de relief reste au même endroit sur les deux photos ; un reflet ou une ombre de la lampe change de place ou de forme. Compare chaque zone avec la première photo, l'illustration et l'holo compris. Un pli vu sous la lampe compte : décris-le dans "plis_recherche" et mets-le dans "plis". Une rayure vue sous la lampe compte aussi, même une seule : mets-la dans "surface" et "surface_niveau". Mets-les aussi dans "defauts" et "zones". Ces photos montrent aussi les 4 coins et les bords de la carte : un coin blanchi, émoussé ou abîmé, des points blancs ou un éclat au bord vus ici comptent aussi, même s'ils ne se voient pas sur la première photo (mets-les dans "coins", "coins_niveau", "bords", "bords_niveau", "defauts" et "zones"). Si ces photos ne montrent aucun relief anormal là où la première photo laissait un doute, dis-le dans "plis_recherche". Le dégradé de lumière, l'ombre de la carte et les reflets de la lampe ne sont pas des défauts. Les positions restent en % de la première photo.`;
  /* « Scanner une carte » (28/11/2026) : la personne peut n'envoyer qu'une photo « Angles » pour une face. La consigne parlait
     toujours de deux photos : avec une seule, on le dit, et on remplace la comparaison entre les deux photos. */
  const BORDS_LUM = n => n > 1 ? BORDS_LUM2 : BORDS_LUM2
    .replace('tu as deux photos de la même face', 'tu as une photo de la même face')
    .replace("Un défaut de relief reste au même endroit sur les deux photos ; un reflet ou une ombre de la lampe change de place ou de forme.", "Avec une seule photo, ne compte un relief que s'il a une ligne claire ET une ombre nette du côté opposé à la lampe ; une tache brillante sans ombre est un reflet.")
    .replace('Ces photos montrent aussi', 'Cette photo montre aussi')
    .replace('Si ces photos ne montrent', 'Si cette photo ne montre');
  async function lumBlocs(urls, L, place) {
    const out = [], max = Math.min(1300000, place / 2);
    if (!Array.isArray(urls) || max < 200000) return out;
    for (let i = 0; i < Math.min(2, urls.length); i++) {
      try {
        const f = faceJpeg(await loadImg(urls[i]), L, { cote: 1600, px: 2600000, signes: max });
        if (f.url && f.url.length <= max) out.push({ type: 'text', text: LUM_TXT[i] }, jpegBlock(f.url));
      } catch (e) { /* photo illisible : l'analyse se fait sans elle */ }
    }
    return out;
  }
  /* Analyse poussée (bêta, 28/11/2026) : en plus du recto et du verso, jusqu'à 8 photos pour la carte, dont des gros
     plans pris de près par la personne (un coin, un bord, un défaut). Ils ne sont pas recadrés : l'IA les situe elle-même sur
     la première photo (champ "gros_plans", ajouté au modèle de réponse seulement quand il y en a). */
  const GROS_CHAMP = '"gros_plans": [{"n": numéro du gros plan, "ou": "où il est sur la carte, en quelques mots", "x": centre de la zone montrée en % de la largeur de la PREMIÈRE photo, "y": en % de sa hauteur, "l": largeur de la zone en % de la largeur, "h": hauteur en % de la hauteur}], ';
  const BORDS_GROS = n => `Gros plans : tu as aussi ${n > 1 ? n + ' photos prises' : 'une photo prise'} de près par la personne, sur des zones de cette face (un coin, un bord, une rayure, un pli…). ${n > 1 ? 'Elles peuvent être tournées' : 'Elle peut être tournée'} ou un peu floue${n > 1 ? 's' : ''}. Pour chaque gros plan, trouve la zone qu'il montre sur la première photo et regarde-la en détail : un défaut vu sur un gros plan compte, même s'il ne se voit pas sur la première photo (rayure fine, blanchiment d'un coin, petit pli, point blanc). Mets-le dans le constat de son critère, dans "defauts" et dans "zones" (position sur la première photo). Remplis le champ "gros_plans", un objet par gros plan, dans l'ordre. Si un gros plan ne montre pas cette carte, mets "ou": "autre carte" et ne t'en sers pas. S'il montre l'AUTRE face de la carte (le dos alors que tu analyses le recto, ou l'inverse), mets "ou": "autre face" et ne t'en sers pas non plus : il est lu avec l'autre face.`;
  /* Analyse poussée : la lecture précédente de la face est donnée à l'IA, qui la vérifie point par point avec les photos en plus.
     Sans elle, chaque lecture repartait de zéro et la note pouvait bouger sans que les photos en plus n'y soient pour rien
     (même photo du Poussifeu : 8 au mieux, puis 9 au mieux, 28/11/2026). Au plus 1 500 signes (limite du relais : 12 000). */
  const BORDS_AVANT = a => {
    const t = (v, n) => S2(v).replace(/\s+/g, ' ').slice(0, n), d = (Array.isArray(a.defauts) ? a.defauts : []).map(v => t(v, 110)).filter(Boolean).slice(0, 4);
    const niv = [['plis', 'plis'], ['taches', 'taches'], ['coins', 'coins_niveau'], ['bords', 'bords_niveau'], ['surface', 'surface_niveau']].map(([l, k]) => `${l} ${t(a[k], 20) || '?'}`).join(', ');
    return `Lecture précédente de cette face : coins : ${t(a.coins, 150) || '?'} ; bords : ${t(a.bords, 150) || '?'} ; surface : ${t(a.surface, 150) || '?'} ; défauts : ${d.length ? d.join(' ; ') : 'aucun'}. Niveaux donnés : ${niv}. Vérifie chacun de ces points avec les photos en plus : garde ce qu'elles ne montrent pas mieux, écarte seulement ce qu'elles prouvent être un reflet, une ombre ou une saleté, et ajoute ce qu'elles montrent de nouveau. Dis dans les constats ce qui est confirmé ou écarté.`.slice(0, 1500);
  };
  /* Même photo, mêmes bords de carte (à 1,5 % près) : la réponse déjà reçue est gardée 30 jours sur l'appareil et revient
     telle quelle (CallItIA.dejaLu, appelé par l'Analyse complète (app/analyse.js) avant de lancer l'IA). L'IA ne lit jamais deux fois
     une photo exactement pareil, et Sonnet 5.5 et Haiku 5.5 refusent le réglage qui enlevait ce hasard (temperature) : la même
     photo du Poussifeu donnait 8 au mieux, puis 9 au mieux, avec les traits du verso replacés à la main à peine ailleurs
     (28/11/2026). Un bord (trait blanc) déplacé de plus de 1,5 % (carte mal trouvée, corrigée) relance la lecture. Pas les traits
     verts : elle se fait sur la carte recadrée par les blancs (31/12/2026). La langue n'entre pas dans la clé : les constats
     courts existent dans les 5 langues (image partagée). LU_V change avec les consignes de l'analyse : les anciennes réponses ne
     reviennent plus. Le modèle est celui de l'analyse, pas le réglage du Mode Live : du 15/12/2026 au 1/1/2027, la réponse était rangée
     avec l'un et cherchée avec l'autre, donc jamais retrouvée, et la même photo était relue et repayée. */
  const LU_V = '2027-01-01-bords-a-part', LU_CLE = 'callit.iaLu', LU_MAX = 40, LU_DUREE = 30 * 864e5, LU_ECART = 1.5;
  async function cleLu(url, side, carte) {
    try {
      if (typeof url !== 'string' || !url.startsWith('data:') || !window.crypto || !crypto.subtle) return null;
      // la carte reconnue (sa finition) fait partie de la question : même photo + même carte = même résultat
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(carte ? url + '|' + carte : url)));
      return [LU_V, IA_ANALYSE, side, Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')].join('|');
    } catch (e) { return null; }
  }
  const luTout = () => { try { const o = JSON.parse(localStorage.getItem(LU_CLE) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const memesBords = (a, b) => Array.isArray(a) && Array.isArray(b) && [0, 3, 4, 7].every(i => Math.abs(+a[i] - +b[i]) <= LU_ECART);
  async function dejaLu(url, side, L, carte) {
    const k = await cleLu(url, side, carte), e = k && luTout()[k];
    return e && e.r && e.r.j && Date.now() - e.t < LU_DUREE && memesBords(e.L, L) ? (r => { unPointDos(r.j, side); return r; })(JSON.parse(JSON.stringify(e.r))) : null; // lecture gardée d'avant la règle : même note qu'une neuve
  }
  async function garderLu(url, side, L, r, carte) {
    // Seulement une vraie lecture (notes données) : une réponse vide ou illisible ne doit pas revenir pendant 30 jours
    const bon = r && !r.err && r.j && r.j.visible !== false && r.j.notes && ['coins', 'bords', 'surface'].some(c => +r.j.notes[c] >= 1);
    const k = bon && Array.isArray(L) ? await cleLu(url, side, carte) : null; if (!k) return;
    const tout = Object.assign(luTout(), { [k]: { t: Date.now(), L: L.map(v => Math.round(+v * 100) / 100), r } }), now = Date.now();
    const garde = Object.entries(tout).filter(([, e]) => e && e.t && now - e.t < LU_DUREE).sort((a, b) => b[1].t - a[1].t).slice(0, LU_MAX);
    try { localStorage.setItem(LU_CLE, JSON.stringify(Object.fromEntries(garde))); } catch (e) { /* appareil plein : la réponse reste seulement à l'écran */ }
  }
  // La carte entière sur une photo en plus : contour donné (q) ou trouvé ici, carte redressée et ses 4 coins de près.
  // Les mêmes images que celles montrées dans « Scanner une carte » (ce qui part vraiment à l'analyse). null : pas de carte entière.
  async function carteGros(im, q) {
    const R = window.CallItRedresse; if (!R || !R.warp) return null;
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, dist = (a, b) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H); // q en fractions de la photo
    const donne = Array.isArray(q) && q.length === 4;
    if (!donne) { const c = await R.carteDe(im); q = c.ok && !c.coupee && !c.approx ? c.q : null; }
    const ok = q && q.length === 4 && (donne || (() => { const l = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, r = Math.min(l, h) / Math.max(l, h); return r > 0.62 && r < 0.82 && l * h > 0.2 * W * H; })());
    if (!ok) return null;
    const st = R.warp(im, q, 0.02, 1600), sim = typeof st === 'string' ? await loadImg(st) : null;
    const cz = sim ? cornerCrops(sim, 0, 0, sim.naturalWidth || sim.width, sim.naturalHeight || sim.height) : null;
    return cz ? { q, sim, carte: st, cz } : null;
  }
  /* Gros plans de la face. Une photo où la carte est en entier (« les coins sur une autre photo », 01/12/2026) partait
     réduite à 1 400 px, carte comprise : ses coins n'étaient pas plus nets que sur la première photo et l'IA n'en tirait rien.
     Maintenant la carte y est retrouvée et redressée, et ses 4 coins partent de près (comme ceux de la première photo), avec
     la carte entière si la place le permet. imgs : nombre d'images encore permises par le relais. Renvoie { blocs, n }. */
  const OU_TXT = { hg: 'le coin en haut à gauche', hd: 'le coin en haut à droite', bg: 'le coin en bas à gauche', bd: 'le coin en bas à droite', bord: 'un bord', surface: 'une zone de la surface' };
  const pleine = async u => { const F = await CallItRedresse.finesse(u).catch(() => null); return F ? F.im : loadImg(u); }; // la photo d'un détail, pas sa réduction à 2 000 px pour l'écran
  async function grosBlocs(urls, place, imgs) {
    const out = []; let n = 0; if (!Array.isArray(urls) || !urls.length) return { blocs: out, n };
    const max = Math.min(900000, place / urls.length); if (max < 120000) return { blocs: out, n };
    const reduit = (im, max) => { const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height; let k = Math.min(1, 1400 / Math.max(W, H)), url = '';
      for (let t = 0; t < 4; t++) { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', 0.86); if (url.length <= max) break; k *= 0.75; }
      return url.length <= max ? url : ''; };
    for (let i = 0; i < urls.length; i++) {
      try {
        const im = await pleine(urls[i] && typeof urls[i] === 'object' ? urls[i].url : urls[i]), reste = urls.length - i - 1; let fait = false;
        // La carte entière sur ce gros plan ? (coins trouvés, rectangle aux proportions d'une carte, assez grand)
        // u : l'adresse de la photo, ou { url, q } : q = contour posé dans « Scanner une carte » (fractions de la photo), null = la
        // personne a dit « pas la carte entière » (la photo part telle quelle)
        const u = urls[i], q0 = u && typeof u === 'object' ? u.q : undefined;
        if (q0 !== null && imgs - out.filter(b => b.type === 'image').length - reste >= 4) {
          const C = await carteGros(im, q0), sim = C && C.sim, cz = C && C.cz;
          if (cz && cz.every(z => z.length <= max / 4)) {
            const entiere = imgs - out.filter(b => b.type === 'image').length - reste >= 5 ? reduit(sim, max - cz.reduce((a, z) => a + z.length, 0)) : '';
            out.push({ type: 'text', text: `Gros plan n° ${i + 1} de cette face : une autre photo de la carte en entier${entiere ? ' (ci-dessous), puis ses 4 coins de près' : ', dont voici les 4 coins de près'} (haut gauche, haut droit, bas droit, bas gauche, dans le sens de cette photo, qui peut être tournée par rapport à la première). Les défauts de ces coins comptent :` });
            if (entiere) out.push(jpegBlock(entiere));
            cz.forEach(z => out.push(jpegBlock(z))); n++; fait = true;
          }
        }
        if (fait) continue;
        const url = reduit(im, max);
        if (url && u && u.flou) { out.push({ type: 'text', text: `Gros plan n° ${i + 1} de cette face : une photo floue de la carte en entier. Elle sert seulement à chercher un pli ; ne juge ni les coins, ni les bords, ni les rayures dessus :` }, jpegBlock(url)); n++; continue; }
        const ou = u && typeof u === 'object' && OU_TXT[u.ou];
        if (url) { out.push({ type: 'text', text: `Gros plan n° ${i + 1} de cette face, pris de près${ou ? ` ; d'après la personne, il montre ${ou} : regarde cette zone en détail` : ''} :` }, jpegBlock(url)); n++; }
      } catch (e) { /* gros plan illisible : l'analyse se fait sans lui */ }
    }
    return { blocs: out, n };
  }
  // Positions des gros plans : du cadrage envoyé (carte et sa marge) à la photo d'origine, comme zonesPhoto
  function grosPhoto(j, box) {
    if (!j || !Array.isArray(j.gros_plans) || !box) return j;
    const [bx, by, bw, bh] = box, n = v => v !== null && v !== '' && isFinite(+v);
    j.gros_plans = j.gros_plans.map(g => g && typeof g === 'object' && n(g.x) && n(g.y)
      ? Object.assign({}, g, { x: bx + +g.x * bw / 100, y: by + +g.y * bh / 100 }, n(g.l) ? { l: +g.l * bw / 100 } : {}, n(g.h) ? { h: +g.h * bh / 100 } : {}) : g);
    return j;
  }
  // Les zooms de la face, s'ils ont TOUS leur place sur cette photo : { couches : ceux à lire (neuf) ; places : tous }, sinon null (lecture habituelle)
  function zoomsPoses(L, gros, url, neuf) {
    const Z = window.CallItZooms; if (!Z || !zonesMode() || !gros.length || !gros.every(g => g && g.pose && g.pose.h && g.pose.img === url && memesBords(g.pose.L, L))) return null;
    const w = L[3] - L[0], h = L[7] - L[4];
    return { couches: Z.couches(gros.filter(neuf).map(g => ({ url: g.url, h: g.pose.h, box: g.pose.box }))), places: gros.map(({ pose: { box: [x, y, l, k] } }, i) => ({ n: i + 1, ou: '', x: L[0] + (x + l / 2) * w / 100, y: L[4] + (y + k / 2) * h / 100, l: l * w / 100, h: k * h / 100 })) };
  }
  async function cornerZooms(src, L) {
    const R = window.CallItRedresse; if (!src) return null;
    try {
      const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height; if (!W || !H) return null;
      const box = Array.isArray(L) && L.length === 8 && L.every(v => isFinite(v)) && L[3] - L[0] > 20 && L[7] - L[4] > 20;
      if (box) return cornerCrops(src, L[0] / 100 * W, L[4] / 100 * H, (L[3] - L[0]) / 100 * W, (L[7] - L[4]) / 100 * H);
      if (!R) return null;
      const k = Math.min(1, 2400 / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
      const c = await R.aPlat(await loadImg(cv.toDataURL('image/jpeg', 0.95)), { marge: 0.02 }); if (!c) return null;
      const st = await loadImg(c.url);
      return cornerCrops(st, 0, 0, st.naturalWidth || st.width, st.naturalHeight || st.height);
    } catch (e) { return null; }
  }
  /* La lecture habituelle (avant celle par zones) : la face, ses 4 coins, ses photos sous la lampe, ses gros plans et ses deux moitiés
     agrandies dans une demande. Elle sert quand un zoom n'a pas trouvé sa place, ou si la réponse par zones n'a pas la bonne forme. */
  async function lectureHabituelle(url, side, L, o, plat) {
    const im = await CallItGrosPlans.entiere(plat, url), zs = await cornerZooms(im, L), f = faceJpeg(im, L);
    const coins = zs ? zs.flatMap((z, i) => [{ type: 'text', text: `Gros plan du coin ${['haut gauche', 'haut droit', 'bas droit', 'bas gauche'][i]} :` }, jpegBlock(z)]) : [];
    const poids = l => l.reduce((a, b) => a + (b.source ? b.source.data.length : 0), 0);
    const lum = o.lum ? await lumBlocs(o.lum.map(u => u.url || u), L, 5500000 - f.url.length - poids(coins)) : [];
    // Le relais prend 18 images au plus : la face, ses 4 coins, les photos sous la lampe, puis les gros plans ; les deux
    // moitiés agrandies passent en dernier, s'il reste de la place
    const nImg = l => l.filter(b => b.type === 'image').length;
    const G = o.gros ? await grosBlocs(o.gros, 5500000 - f.url.length - poids(coins) - poids(lum) - 700000, 18 - 1 - nImg(coins) - nImg(lum)) : { blocs: [], n: 0 }, gros = G.blocs;
    const extra = [...lum, ...gros, ...coins];
    if (1 + nImg(extra) + 2 <= 18) extra.push(...halfZooms(im, L, side, 5500000 - f.url.length - poids(extra), f.k));
    const modele = gros.length ? BORDS_PROMPT.replace('"caches": [', GROS_CHAMP + '"caches": [') : BORDS_PROMPT, avant = (lum.length || gros.length) && o.avant && typeof o.avant === 'object' ? '\n' + BORDS_AVANT(o.avant) : '';
    // La même demande, lue une ou plusieurs fois en même temps (nLectures), puis réunie par une règle fixe (fusion)
    const consigne = modele + '\n' + BORDS_FACE(side) + '\n' + BORDS_CACHES + (lum.length ? '\n' + BORDS_LUM(lum.length / 2) : '') + (G.n ? '\n' + BORDS_GROS(G.n) : '') + (o.carte ? '\n' + o.carte : '') + avant;
    const lues = await Promise.allSettled(Array.from({ length: nLectures() }, () => askClaude(iaAuth(), consigne, 4096, f.url, extra)));
    const faites = lues.filter(x => x.status === 'fulfilled').map(x => x.value);
    if (!faites.length) throw lues[0].reason;
    const pleines = faites.filter(v => v && typeof v === 'object' && (v.notes || v.visible === false));
    return { j: grosPhoto(zonesPhoto(pleines.length > 1 ? fusion(pleines, side) : pleines[0] || faites[0], f.box), f.box), lum: lum.length / 2, gros: G.n };
  }
  // Aujourd'hui : clé de test sur l'appareil. Plus tard : réservé à l'abonnement (même porte d'entrée, ready()).
  window.CallItIA = {
    ready: () => iaOn() && !!iaAuth(),
    verifie: cleVerifie, // la clé de l'appareil est-elle encore acceptée ? (avant une analyse)
    // Lectures comptées (relais de CallIt! : testeurs, ou 30 lectures par mois pour tout compte connecté) : ce qu'il en reste, à montrer près du bouton
    compte: () => relayOn() ? relayNote() : '',
    // Lecture IA lancée sans geste de l'utilisateur : seulement avec sa propre clé, pour ne jamais user ses lectures du mois à sa place
    auto: () => !!iaKey(),
    async coins(url) {
      try {
        const j = await askClaude(iaAuth(), COINS_PROMPT, 1024, await smallJpeg(url));
        const pt = v => Array.isArray(v) && v.length === 2 && v.every(n => isFinite(+n)) ? [Math.max(0, Math.min(100, +v[0])) / 100, Math.max(0, Math.min(100, +v[1])) / 100] : null;
        const q = [pt(j.hg), pt(j.hd), pt(j.bd), pt(j.bg)];
        if (j.visible === false || q.some(x => !x)) return { err: 'On ne voit pas bien la carte : reprends la photo plus nette, la carte en entier.' };
        return { q, face: j.face === 'verso' ? 'verso' : j.face === 'recto' ? 'recto' : null };
      } catch (e) { return { err: iaError(e) }; }
    },
    async question(url, msgs, ctx, url2) {
      try { return { a: await askText(iaAuth(), msgs, await smallJpeg(url), ctx || '', url2 ? await smallJpeg(url2) : null) }; }
      catch (e) { return { err: iaError(e) }; }
    },
    // Photo d'une carte (scan de l'appli) : l'IA lit la carte, on la retrouve dans la base, et si seul le nom est lu,
    // l'IA compare la photo aux images officielles des versions possibles. Renvoie { results, sure, lang, reverse, edition1, tampon, cartes }.
    async identify(url) {
      try {
        const key = iaAuth(), small = await smallJpeg(url), zoom = await cardZoom(await loadImg(url));
        const j = await askClaude(key, cardPrompt('photo'), 1024, small, zoomBlocks(zoom), CARD_SCHEMA);
        if (j.type === 'dos') return { none: 'dos' };
        if (j.type !== 'carte' || (!S2(j.nom) && !S2(j.nom_en) && !S2(j.numero))) return { none: j.type === 'scelle' ? 'scelle' : 'rien' };
        const m = liveMatch([S2(j.nom), S2(j.nom_en), S2(j.numero), S2(j.code_set), S2(j.set)].join('\n'), iaSeen(j));
        const lang = S2(j.langue).toLowerCase(), asia = l => ['ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id'].includes(l);
        let results = m.results.slice();
        // Langue lue : les cartes de la bonne région d'abord (japonaises si la carte est japonaise, et inversement)
        if (lang) results.sort((a, b) => ((asia(lang) !== (a.set.reg !== 'en')) - (asia(lang) !== (b.set.reg !== 'en'))));
        // Sûre : le numéro lu est celui de la 1re carte, et aucune autre carte proposée ne porte ce numéro
        const sure = numHit(m) && results.filter(c => c.numN === results[0].numN).length === 1;
        // Seul le nom est lu : le dessin de la carte (empreinte.js, gratuit, sur l'appareil) choisit la version s'il est sûr ;
        // sinon il range les versions, et l'IA compare les images officielles (une lecture de plus)
        let byDrawing = false;
        if (!numHit(m) && results.length > 1 && window.CallItEmpreinte) {
          const im = await CallItEmpreinte.match(url).catch(() => null);
          if (im) {
            const rank = new Map(im.list.map((x, i) => [x.c, i])), g = im.group.filter(c => results.includes(c));
            results.sort((a, b) => (rank.has(a) ? rank.get(a) : 999) - (rank.has(b) ? rank.get(b) : 999));
            if (im.sure && g.length === 1) { results = [g[0], ...results.filter(c => c !== g[0])]; byDrawing = true; }
          }
        }
        if (!numHit(m) && results.length > 1 && !byDrawing) {
          const hit = await pickVersion(key, small, zoom, results.slice(0, 12), S2(j.nom) || S2(j.nom_en));
          if (hit) results = [hit, ...results.filter(c => c !== hit)];
        }
        return { results: results.slice(0, 30), sure: !!sure && results.length > 0, lang: results[0] && lvLangs(results[0]).includes(lang) ? lang : '', reverse: j.reverse === true, edition1: j.edition1 === true, tampon: S2(j.tampon).slice(0, 60), cartes: +j.cartes || 1 };
      } catch (e) { return { err: iaError(e) }; }
    },
    // side : « recto » ou « verso » (une tache au recto pèse bien plus lourd chez PSA)
    // o.lum : les deux photos « sous la lumière » de cette face (lumiere.js), à la même échelle que url
    // o.gros : gros plans de la face ; o.avant : sa lecture précédente (j), gardée si elle est par zones, sinon vérifiée par l'IA avec ces
    // photos en plus. Une photo déjà lue la fois d'avant porte « lu » ({ url, lu }) : elle n'est pas relue si la lecture est gardée
    async bords(url, side, L, o) { enAnalyse++; try { return await this.bordsLire(url, side, L, o); } finally { enAnalyse--; } },
    async bordsLire(url, side, L, o) {
      try {
        o = o || {}; const im = await loadImg(url), lampes = o.lum || [], gros = o.gros || [];
        /* Zooms retrouvés sur la carte (pose, scanner-carte.js) : posés à leur place sur une copie de la carte, lue avec la même
           demande que la photo de départ, puis réunie avec elle (zonesUnir) : un défaut vu deux fois au même endroit compte une
           fois. Avant (mesuré le 31/12/2026, 4 faces) : un seul zoom faisait passer toute la face à l'ancienne lecture, l'IA devinait
           où était le zoom, et le pli du Lugia sortait deux fois (surface et bord). Un zoom sans place : lecture habituelle. */
        /* Photo de détail ajoutée après coup (1/1/2027) : même photo, mêmes contours, la première lecture est gardée (base) et réunie avec
           celle des photos nouvelles seulement. La note ne bouge donc que si l'une d'elles montre quelque chose. */
        const zm = zonesMode(), lu = zm && o.avant && o.avant.bords_lus, deja = lu && memesBords(lu.L, L) ? lu.c : null, z0 = deja && o.avant.zones_lues;
        const garde = z0 && z0.comptes && Array.isArray(z0.box) ? z0 : null, neuf = u => !(garde && u && u.lu);
        const poses = zoomsPoses(L, gros, url, neuf), parZones = zm && (!gros.length || !!poses), base = parZones ? garde : null;
        // L'image officielle se pose sur la photo pendant la lecture (5 cadres de départ essayés, quelques secondes)
        const offP = o.ref ? chargeOff(o.ref).catch(() => null) : Promise.resolve(null), tcP = o.ref && !base ? traitsChercher(im, L, offP) : Promise.resolve(null);
        const tp = tcP.then(tc => traitsTries() && !parZones && tc && !(CallItTraits.coupee && CallItTraits.coupee(tc.recalage)) ? traitsLancer(tc) : null);
        // Précis et Expert : lecture par zones (une demande par photo, codes fermés). Sinon, ou si sa réponse n'a pas la bonne forme,
        // la lecture habituelle.
        const surfP = o.surface && Array.isArray(L) && L.length === 8 ? surfaceLire(im, L, side).catch(() => null) : null; // annonce eBay : rayures lues par morceaux agrandis
        /* Les images de la face, et ses bords lus à part : les mêmes pour les deux sortes de lecture. Un détail ajouté après coup : les bords
           déjà lus servent encore. Sans ticket, le relais compte chaque demande en plus : cette question ne part pas. */
        const aPart = zm && !deja && !!(iaKey() || anaTicket), plP = zm && !base ? zonesPlanches(im, L, { url, bords: aPart }) : null, bP = deja || (aPart ? bords30Lire(side, plP, offP).catch(rate => ({ rate })) : null); // ratée : voir bordsVus
        let j = parZones ? await zonesLire(im, url, L, side, o.carte, [...(poses ? lampes.slice(0, 2) : lampes).filter(neuf), ...(poses ? poses.couches.map(zooms => ({ zooms })) : [])], offP, surfP, plP, bP, base) : null, H = null;
        if (!j) { const [h, b] = await Promise.all([lectureHabituelle(url, side, L, o, im), bP]), c = bordsVus(b, h.j); H = h; j = c ? bordsPoser(h.j, c, side, (await plP).box) : h.j; }
        const vus = bordsVus(await bP, j);
        // Carte coupée sur la photo (14/12/2026, Umbreon rogné dans sa bordure noté quand même) : pas de note, on demande la carte entière
        const tc = await tcP;
        if (tc && CallItTraits.coupee && CallItTraits.coupee(tc.recalage)) return { err: COUPEE_TXT[(typeof UI === 'string' && COUPEE_TXT[UI]) ? UI : 'fr'] };
        const tr2 = traitsAppliquer(j, L, await tp);
        if (poses && j && typeof j === 'object') j.gros_plans = poses.places; // places exactes, déjà en % de la photo
        const r = { j: psaPlafond(surfacePoser(j, await surfP, L), side), lum: H ? H.lum : Math.min(2, lampes.length), gros: poses ? poses.places.length : H ? H.gros : 0, carte: o.carte ? 1 : 0, ...(tr2 ? { traits: tr2 } : {}), ...(base ? { L: lu.L } : {}) }; // L : les contours de la lecture gardée
        if (vus) r.j.bords_lus = deja ? lu : { L: L.map(v => Math.round(v * 100) / 100), c: vus };
        if (!lampes.length && !gros.length && !o.passage) await garderLu(url, side, L, r, o.carte); // passage : photo d'un vendeur eBay, rien n'est gardé (annonce-etat.js)
        return r;
      } catch (e) { return { err: iaError(e) }; }
    },
    photos: urls => photosTri(urls).catch(() => null), // photos d'une annonce triées (annonce-etat.js) ; null : tri impossible
    // La carte est-elle mal détourée ou coupée ? Comparaison avec l'image officielle, sur l'appareil, sans lecture payante (annonce-etat.js)
    async coupee(url, L, ref) { try { const tc = ref && await traitsChercher(await loadImg(url), L, chargeOff(ref).catch(() => null)); return !!(tc && CallItTraits.coupee && CallItTraits.coupee(tc.recalage)); } catch (e) { return false; } },
    plafond: psaCap,
    zones: { versJ: zonesVersJ, planches: zonesPlanches, placer: zonesPlacer, comptes: zonesComptes, unir: zonesUnir, imprimes: bordsImprimes, sansImprime: zonesSansImprime, surface: surfacePoser, surfaceLire, bords30: { question: BORDS30_PROMPT, cases: bords30Cases, comptes: bords30Comptes, poser: bordsPoser } }, // lecture par zones (essais : outils/essai_zones.mjs, essai_bords.mjs)
    sansDefauts, // la face relue sans les défauts retirés (defauts.js)
    deuxFaces, // l'avant et l'arrière comparés : un trait au même endroit des deux côtés est un pli (app.js, annonce-etat.js, attente-analyse.js)
    fusion, // plusieurs lectures d'une face réunies (essais : outils/essai_fusion.mjs)
    // Crédits (credits.js) : les analyses passent-elles par le relais de CallIt! (crédits comptés) ? Quel mode sera payé ?
    relais: () => !iaKey() && relayOn(),
    mode: () => 'rapide', // un seul mode : l'analyse est payée au prix unique (cout_rapide, outils/supabase/analyse_unique.sql)
    ticket: t => { anaTicket = t || null; },
    rafraichir: () => relayCheck(true),
    dejaLu: (url, side, L, carte) => dejaLu(url, side, L, carte).catch(() => null), memesBords,
    // « Scanner une carte » : ce qui partira d'une photo en plus (contour, carte redressée, 4 coins), pour le montrer
    carteGros: async (url, q) => { try { const C = await carteGros(await pleine(url), q); return C ? { q: C.q, carte: C.carte, coins: C.cz } : null; } catch (e) { return null; } },
  };
  const nearGrade = g => (g >= 9.75 ? '10' : g >= 9.25 ? '9.5' : g >= 8.5 ? '9' : g >= 7.5 ? '8' : g >= 6.5 ? '7' : '6');
  function pgHtml() {
    const p = st.pregrade; if (!p || p.key !== st.key) return '';
    if (p.wait) return `<div class="lv-block lv-pg"><div class="small">Examen de la carte…</div></div>`;
    if (p.err) return `<div class="lv-block lv-pg"><div class="small">${esc(p.err)}</div></div>`;
    const PF = st.pgFaces && st.pgFaces.key === st.key ? st.pgFaces : {};
    const ok = r => r && r.j && r.j.visible !== false && r.lo != null;
    // Onglets Recto / Verso (✓ = face déjà évaluée), et lien pour corriger le sens si l'IA s'est trompée
    const tabs = `<div class="lv-pgfaces"><div class="face" role="group" aria-label="${esc(tr('Face de la carte'))}">${[['recto', 'Avant'], ['verso', 'Arrière']].map(([k, l]) => `<button type="button" data-lv="pgside" data-v="${k}" aria-pressed="${p.side === k}">${esc(tr(l))}${ok(PF[k]) ? ' ✓' : ''}</button>`).join('')}</div>${p.j ? `<button type="button" class="linkbtn" data-lv="pgflip">${esc(tr(p.side === 'verso' ? 'C’est l’avant' : 'C’est l’arrière'))}</button>` : ''}</div>`;
    if (p.empty) return `<div class="lv-block lv-pg">${tabs}<div class="small">${esc(tr(p.side === 'verso' ? 'Pas encore de photo de l’arrière : quand le vendeur montre le dos de la carte, clique sur « Pré-gradation ».' : 'Pas encore de photo de l’avant : quand le vendeur montre la face de la carte, clique sur « Pré-gradation ».'))}</div></div>`;
    const j = p.j || {};
    const todo = ok(PF.recto) && !ok(PF.verso) ? 'verso' : ok(PF.verso) && !ok(PF.recto) ? 'recto' : null;
    const next = todo ? `<div class="lv-pgnext"><span class="small">${esc(tr(todo === 'verso' ? 'L’avant est fait. Quand le vendeur retourne la carte :' : 'L’arrière est fait. Quand le vendeur montre la face :'))}</span><button type="button" class="btn small" data-lv="iapg">${icon('camera', 16)} ${esc(tr(todo === 'verso' ? 'Prendre l’arrière' : 'Prendre l’avant'))}</button></div>` : '';
    if (j.visible === false || p.lo == null) return `<div class="lv-block lv-pg">${tabs}<b>Pré-gradation impossible</b><div class="small">L’image ne montre pas assez bien la carte. Demande au vendeur de la montrer de près, bien à plat, ou prends une photo nette.</div></div>`;
    // Les deux faces évaluées : la note tient compte des deux (la plus basse l'emporte)
    const both = ok(PF.recto) && ok(PF.verso) ? [PF.recto, PF.verso] : null;
    const sum = both ? (() => { const lo2 = Math.min(...both.map(r => Math.min(r.lo, r.hi || r.lo))), hi2 = Math.min(...both.map(r => Math.max(r.lo, r.hi || r.lo))), cp = both.every(r => r.ctrPsa && !r.doubt) ? Math.min(...both.map(r => r.ctrPsa)) : null;
      return `<div class="lv-pgboth"><span>${esc(tr('Avant + arrière'))}</span><b class="num">${lo2 === hi2 ? 'PSA ' + lo2 : esc(F('PSA {0} à {1}', lo2, Math.max(lo2, hi2)))}</b>${cp ? `<span>${esc(F('centrage au mieux PSA {0}', cp))}</span>` : ''}</div>`; })() : '';
    // Une seule face vue : PSA 8 au plus, comme dans l'Analyse complète (l'autre face peut cacher un pli ou une tache)
    const une = !both, hi = Math.min(Math.max(p.lo, p.hi || p.lo), une ? 8 : 10), lo = Math.min(Math.min(p.lo, p.hi || p.lo), hi), g = nearGrade((lo + hi) / 2);
    const def = Array.isArray(j.defauts) ? j.defauts.map(S2).filter(Boolean).slice(0, 6) : [];
    const fig = p.straight ? `<div class="lv-pgfigw"><div class="lv-pgfig${st.pgBig ? ' big' : ''}"><img src="${p.straight}" alt="${esc(tr('Carte redressée'))}" draggable="false">${p.L ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[0, 1, 2, 3].map(i => `<line data-i="${i}" x1="${p.L[i]}" x2="${p.L[i]}" y1="0" y2="100" class="${i === 0 || i === 3 ? 'o' : 'i'}"/>`).join('')}${[4, 5, 6, 7].map(i => `<line data-i="${i}" y1="${p.L[i]}" y2="${p.L[i]}" x1="0" x2="100" class="${i === 4 || i === 7 ? 'o' : 'i'}"/>`).join('')}</svg>` : ''}</div>
      <div class="lv-pgfigbar"><button type="button" class="btn small" data-lv="pgzoom">${bi(st.pgBig, esc(tr('Agrandir')), esc(tr('Réduire')))}</button>${p.L ? `<span class="small">${esc(tr('Fais glisser un trait pour l’ajuster.'))}</span>` : ''}</div></div>` : '';
    const lines = L => L ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[0, 1, 2, 3].map(i => `<line x1="${L[i]}" x2="${L[i]}" y1="0" y2="100" class="${i === 0 || i === 3 ? 'o' : 'i'}"/>`).join('')}${[4, 5, 6, 7].map(i => `<line y1="${L[i]}" y2="${L[i]}" x1="0" x2="100" class="${i === 4 || i === 7 ? 'o' : 'i'}"/>`).join('')}</svg>` : '';
    const duo = both && !st.pgBig && both.every(r => r.straight) ? `<div class="lv-pgduo">${[['recto', 'Avant'], ['verso', 'Arrière']].map(([k, l]) => { const r = PF[k]; return `<button type="button" class="lv-pgduoc" data-lv="pgduo" data-v="${k}" title="${esc(tr('Agrandir pour ajuster les traits'))}"><span class="lv-pgfig"><img src="${r.straight}" alt="${esc(tr(l))}" draggable="false">${lines(r.L)}</span><b>${esc(tr(l))}</b>${r.lr != null ? `<span class="num">${esc(tr('G/D'))} ${r.lr}/${100 - r.lr}</span><span class="num">${esc(tr('H/B'))} ${r.tb}/${100 - r.tb}</span>${r.ctrPsa && !r.doubt ? `<span class="small">${esc(F('centrage au mieux PSA {0}', r.ctrPsa))}</span>` : ''}` : `<span class="small">${esc(tr('Bordures pas assez nettes'))}</span>`}</button>`; }).join('')}</div>` : '';
    const meas = p.lr != null ? `<div class="lv-pgm">
        <div class="lv-pgtile"><span>${esc(tr('Gauche / Droite'))}</span><b class="num">${p.lr}/${100 - p.lr}</b></div>
        <div class="lv-pgtile"><span>${esc(tr('Haut / Bas'))}</span><b class="num">${p.tb}/${100 - p.tb}</b></div>
        <div class="lv-pgcap">${esc(p.doubt ? tr('Mesure peu probable : un trait est sans doute mal placé. Fais-le glisser sur la bordure.') : F('Au mieux PSA {0} pour le centrage', p.ctrPsa))}</div>${p.adjusted ? `<div class="small">${esc(tr('Traits ajustés à la main.'))}</div>` : p.guided ? `<div class="small">${esc(tr('Bordures placées grâce à l’image officielle de la carte.'))}</div>` : ''}</div>`
      : p.straight ? `<div class="lv-pgm"><div class="small">${esc(tr('Carte redressée, mais les bordures ne sont pas assez nettes pour être mesurées.'))}</div></div>` : '';
    // Une tuile par critère : pictogramme, niveau en 3 barres (bon / moyen / abîmé) et le constat de l'IA
    const PIC = { Coins: '<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M5 8V6a2.5 2.5 0 0 1 2.5-2.5h2"/><path d="M14.5 3.5h2A2.5 2.5 0 0 1 19 6v2"/><path d="M19 16v2a2.5 2.5 0 0 1-2.5 2.5h-2"/><path d="M9.5 20.5h-2A2.5 2.5 0 0 1 5 18v-2"/>', Bords: '<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M7.8 3.5h8.4"/><path d="M19 6.5v11"/><path d="M16.2 20.5H7.8"/><path d="M5 17.5v-11"/>', Surface: '<path d="M12 4l1.7 4.3L18 10l-4.3 1.7L12 16l-1.7-4.3L6 10l4.3-1.7z"/><path d="M18 16l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"/>', Centrage: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><rect x="8" y="7.5" width="8" height="9" rx="1"/>' };
    const NIV = { bon: [3, 'Bon'], moyen: [2, 'Moyen'], abime: [1, 'Abîmé'] };
    const row = (t, v, lv) => { if (!S2(v)) return ''; const n = NIV[S2(lv).toLowerCase().replace('î', 'i')];
      return `<div class="lv-pgc"><div class="lv-pgch"><span class="lv-pgic"><svg viewBox="0 0 24 24" aria-hidden="true">${PIC[t] || ''}</svg></span><span class="lv-pgct">${esc(tr(t))}</span>${n ? `<span class="lv-pglv l${n[0]}" title="${esc(tr(n[1]))}"><i></i><i></i><i></i><em>${esc(tr(n[1]))}</em></span>` : ''}</div><b>${esc(S2(v))}</b></div>`; };
    const nv = j.niveaux && typeof j.niveaux === 'object' ? j.niveaux : {};
    const imgBad = /flou|blur|sfoc|unscharf|borros|reflet|reflect|riflesso|compress|qualit|image|photo|capture|plastique|étui|sleeve|toploader/i;
    const defs = def.filter(d => !imgBad.test(d));
    return `<div class="lv-block lv-pg">
      <div class="lv-pghead"><div><span class="eyebrow">${esc(tr('Estimation'))}</span><b>${esc(tr('Pré-gradation'))}</b></div><span class="lv-pgnote num">${lo === hi ? 'PSA ' + lo : esc(F('PSA {0} à {1}', lo, hi))}</span></div>
      ${tabs}${next}${sum}
      ${duo || (fig ? `<div class="lv-pgimg${st.pgBig ? ' big' : ''}">${fig}${meas}</div>` : '')}
      <div class="lv-pgd">${p.lr == null ? row('Centrage', [S2(j.centrage), S2(j.centrage_hb)].filter(Boolean).join(' · ')) : ''}${row('Coins', j.coins, nv.coins)}${row('Bords', j.bords, nv.bords)}${row('Surface', j.surface, nv.surface)}</div>
      ${defs.length ? `<div class="lv-pgtags"><span>${esc(tr('Défauts'))}</span>${defs.map(d => `<em>${esc(d)}</em>`).join('')}</div>` : ''}
      ${j.holo_bleed === true ? `<div class="lv-pgbleed"><b>${esc(tr('Holo bleed possible'))}</b><span class="small">${esc(tr('Le motif holo semble déborder hors de l’illustration. Erreur d’impression recherchée par certains collectionneurs, sans effet sur la note. À vérifier de près.'))}</span></div>` : ''}
      <div class="small lv-pgwarn">${esc(F('Estimation sur image, pas une note officielle. Fiabilité : {0}.', tr(S2(j.fiabilite) || 'faible')))}</div>
      <div class="lv-pgact"><button type="button" class="btn small" data-lv="pgapply" data-v="${g}">${esc(F('Voir la cote en PSA {0}', g))}</button><button type="button" class="linkbtn" data-lv="pgctr">${esc(tr('Mesurer le centrage précisément'))}</button></div></div>`;
  }
  /* L'IA a lu le nom mais pas le numéro (ex. un Mew parmi des dizaines de versions) : on lui montre l'image du live
     et les images officielles des versions possibles (les plus chères d'abord), et elle désigne celle qui correspond. */
  async function aiVersions(name) {
    if (typeof imagesPretes === 'function') await imagesPretes(); // Magic : adresses des images arrivées
    const cands = st.results.slice(0, 16).map(c => { try { const l = PKM ? imgOrder(c, prefLang(c)).filter(x => x[0] !== '@')[0] : 'x'; return l ? { c, url: imgUrl(c, l, 'low') } : null; } catch (e) { return null; } }).filter(Boolean);
    if (cands.length < 2) return;
    const shot = st.shot; st.scan.status = 'compare'; draw();
    try {
      const extra = []; cands.forEach((x, i) => extra.push({ type: 'text', text: `Version ${i + 1} :` }, { type: 'image', source: { type: 'url', url: imgAbs(x.url) } }));
      const j = await askClaude(iaAuth(), `La première image est une capture de live montrant une carte « ${name} ». ${st.iaZoom ? 'L’image annoncée comme zoom est la même carte, en gros plan. ' : ''}Les images annoncées « Version 1 », « Version 2 »… sont les versions officielles possibles de cette carte. Compare l'illustration, le cadre, la couleur, le symbole et le texte, et dis laquelle est montrée dans le live.
Réponds uniquement avec un objet JSON : {"version": numéro de la version (0 si aucune ne correspond ou si tu hésites vraiment), "sur": true ou false}`, 300, null, [...zoomBlocks(st.iaZoom), ...extra], VERSION_SCHEMA);
      if (st.shot !== shot || !st.scan || st.scan.status !== 'compare') return; // l'utilisateur est passé à autre chose
      const n = parseInt(j.version, 10), hit = n >= 1 && n <= cands.length ? cands[n - 1].c : null;
      if (!hit) { st.scan.status = 'versions'; draw(); return; }
      st.scan.status = 'fini'; st.scan.via = 'ia'; st.scan.unsure = j.sur === false;
      pick(hit.key); applyVariant(hit); if (st.iaEd && (hit.f & 2)) st.first = true; st.alts = withSameName(hit.key, cands.map(x => x.c.key).filter(k => k !== hit.key).slice(0, 6), 8); draw();
    } catch (e) { if (st.scan && st.scan.status === 'compare') { st.scan.status = 'versions'; draw(); } }
  }
  async function aiScan() {
    const key = iaAuth(); if (!key || !(await freshShot())) return;
    const preview = st.scan && st.scan.preview, wasSealed = sealedMode();
    st.scan = { status: 'ia', preview }; draw();
    try {
      // La capture entière (pour le contexte) + la carte en gros plan si l'appli la trouve
      const shotUrl = colorShot(), zoom = await cardZoom(st.shot && st.shot.src);
      st.iaZoom = zoom; st.iaVar = null;
      const j = await askClaude(key, IA_PROMPT, 1024, shotUrl, zoomBlocks(zoom), CARD_SCHEMA);
      if (j.type === 'dos') { st.scan = { status: 'erreur', text: tr(st.key ? 'C’est le dos de la carte. Pour l’évaluer, clique sur « Pré-gradation ».' : 'C’est le dos de la carte : relis quand le vendeur montre la face.'), preview }; draw(); return; }
      if (j.type === 'rien' || (!S2(j.nom) && !S2(j.nom_en) && !S2(j.numero) && !S2(j.produit))) { st.scan = { status: 'rien', preview, via: 'ia' }; draw(); return; }
      // Sur l'onglet Scellés mais l'IA voit une carte : on repasse sur Cartes au lieu de chercher un produit
      if (wasSealed && j.type === 'carte' && (S2(j.nom) || S2(j.nom_en))) { L.kind = 'cartes'; saveL(); const host = root.parentNode; mount(host); }
      else if (wasSealed || j.type === 'scelle') {
        if (!wasSealed) { L.kind = 'scelles'; saveL(); const host = root.parentNode; mount(host); }
        await showSealed([S2(j.produit), S2(j.nom), S2(j.nom_en)].join('\n'), preview, 'ia'); return;
      }
      const m = liveMatch([S2(j.nom), S2(j.nom_en), S2(j.numero), S2(j.code_set), S2(j.set)].join('\n'), iaSeen(j));
      st.iaHint = { year: +j.annee > 1990 ? +j.annee : 0, delta: j.delta === true, set: norm(S2(j.set)).replace(/^ex /, ''), lang: S2(j.langue).toLowerCase(), ed1: j.edition1 === true, promo: j.promo === true, skel: setSkel(S2(j.set)) };
      showResult(m, preview, 'ia');
      const c = card(), lg = S2(j.langue).toLowerCase();
      if (c && lg && lvLangs(c).includes(lg)) st.lang = lg;
      st.iaEd = j.edition1 === true;
      if (c && (c.f & 2) && j.edition1 === true) st.first = true;
      // Reverse vu : on le choisit. « Pas reverse » ne compte que si l'illustration n'est pas brillante non plus
      // (une carte commune en version holo, vendue en blister, a la même cote « reverse ou holo »).
      st.iaVar = { reverse: j.reverse === true ? true : j.reverse === false && j.holo === false ? false : null, tampon: S2(j.tampon).slice(0, 60) };
      if (c) applyVariant(c);
      if (+j.cartes >= 2 && !st.lot) toast(tr('Plusieurs cartes sur l’image : « Lot » les lit toutes d’un coup.'));
      if (c) draw();
    } catch (e) { st.scan = { status: 'erreur', text: iaError(e), preview }; draw(); }
  }
  // Version vue par l'IA (reverse ou non) : on la choisit pour la cote, seulement si cette carte existe en reverse
  function applyVariant(c) {
    const v = st.iaVar; if (!v || !c || !PKM) return;
    v.key = c.key; v.rev = false;
    if (v.reverse != null && quoteHolo(c) && L.reverse !== v.reverse) { L.reverse = v.reverse; saveL(); }
    if (v.reverse === true && quoteHolo(c)) v.rev = true;
  }

  /* ---------- Suivi de l'enchère : lancé par l'utilisateur, il relit toutes les 2 s le petit cadre du montant
     sur SON écran partagé (rien n'est envoyé, rien ne se connecte à eBay). S'arrête sur Stop, en changeant de carte
     ou en coupant le partage. ---------- */
  let ocrBusy = false;
  const waitOcr = async () => { while (ocrBusy) await new Promise(r => setTimeout(r, 80)); };
  // « 1 234,50 € », « €12.50 », « $1,234 », « 45 » → nombre
  function parseBid(text) {
    const t = String(text).replace(/[Oo](?=[\d.,]*\d)/g, '0');
    const all = [...t.matchAll(/(\d[\d\s.,]*\d|\d)/g)].map(m => ({ s: m[1], i: m.index }));
    if (!all.length) return null;
    const cur = all.find(m => /[€$£¥]/.test(t.slice(Math.max(0, m.i - 2), m.i + m.s.length + 2))) || all[0];
    let x = cur.s.replace(/\s/g, '');
    const lc = x.lastIndexOf(','), ld = x.lastIndexOf('.');
    const dec = Math.max(lc, ld);
    if (dec >= 0 && x.length - dec - 1 <= 2 && x.length - dec - 1 > 0) x = x.slice(0, dec).replace(/[.,]/g, '') + '.' + x.slice(dec + 1);
    else x = x.replace(/[.,]/g, '');
    const v = parseFloat(x); return isNaN(v) || v <= 0 ? null : v;
  }
  function bidCtl() {
    if (!scr) return canScreen() ? `<div class="small lv-bidst">Connecte l’écran du live pour suivre l’enchère automatiquement.</div>` : '';
    const f = st.follow;
    if (f) return `<div class="row lv-bid"><button type="button" class="btn small" data-lv="unfollow"><span class="lv-dot"></span> Stop le suivi</button><span class="small lv-bidst" id="lv-bidst">${esc(f.msg || 'Suivi en cours…')}</span></div>`;
    return `<div class="row lv-bid"><button type="button" class="btn small primary" data-lv="follow">Suivre l’enchère</button>${L.bidZone ? '<button type="button" class="linkbtn" data-lv="follow" data-v="zone">Changer la zone du prix</button>' : ''}</div>`;
  }
  function stopFollow() { if (st.follow) { clearTimeout(st.follow.t); st.follow = null; } }
  function startFollow() {
    stopFollow(); if (!scr || !L.bidZone) { draw(); return; }
    const f = st.follow = { t: 0, msg: 'Suivi en cours…' }; draw();
    const tick = async () => {
      if (st.follow !== f) return;
      if (!ocrBusy && !(st.scan && st.scan.status === 'lecture')) {
        ocrBusy = true;
        try {
          const img = await frame();
          if (img) {
            const z = L.bidZone, W = img.width, H = img.height, sw = Math.max(4, z.w * W), sh = Math.max(4, z.h * H);
            const k = Math.max(1, Math.min(4, 120 / sh)); // un montant d'environ 120 px de haut se lit bien
            const cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
            const g = cv.getContext('2d'); g.filter = 'grayscale(1) contrast(1.6)'; g.drawImage(img, z.x * W, z.y * H, sw, sh, 0, 0, cv.width, cv.height);
            const w = await getOcr(); ocrReady = true;
            await w.setParameters({ tessedit_char_whitelist: '0123456789.,€$£ ', tessedit_pageseg_mode: '7' });
            let r; try { r = await w.recognize(cv); } finally { await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' }); }
            const v = parseBid(r.data.text || ''), now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            if (st.follow !== f) return;
            if (v != null) {
              const val = String(v).replace('.', ',');
              f.msg = F('Enchère lue à {0}', now);
              if (st.livePrice !== val) { const i = root && root.querySelector('#lvlp'); st.livePrice = val; if (i) { i.value = val; i.dispatchEvent(new Event('input', { bubbles: true })); } }
            } else f.msg = F('Montant illisible à {0} : resserre la zone du prix', now);
            const m = root && root.querySelector('#lv-bidst'); if (m) m.textContent = f.msg;
          }
        } catch (e) { f.msg = 'Lecture impossible pour l’instant'; }
        finally { ocrBusy = false; }
      }
      if (st.follow === f) f.t = setTimeout(tick, 2000);
    };
    tick();
  }

  /* ---------- Choix de la zone : on trace un rectangle sur une image de l'écran ---------- */
  function zonePicker() {
    const bid = st.picking && st.picking.kind === 'bid';
    return `<div class="lv-zone"><div class="small" style="font-weight:600">${bid ? 'Trace un rectangle serré autour du montant de l’enchère (seulement le prix), puis valide.' : 'Trace un rectangle autour de l’endroit où la carte apparaît, puis valide.'}</div>
      <div class="lv-zwrap"><canvas id="lvzc"></canvas><div class="lv-zrect" hidden></div></div>
      <div class="row" style="gap:8px"><button type="button" class="btn small primary" data-lv="zoneok">Valider</button>${bid ? '' : '<button type="button" class="btn small" data-lv="zoneall">Tout l’écran</button>'}<button type="button" class="btn small" data-lv="zonecancel">Annuler</button></div></div>`;
  }
  function setupPicker() {
    const p = st.picking, cv = root.querySelector('#lvzc'), rect = root.querySelector('.lv-zrect'); if (!cv || !p) return;
    const k = Math.min(1, 1200 / p.img.width); cv.width = Math.round(p.img.width * k); cv.height = Math.round(p.img.height * k);
    cv.getContext('2d').drawImage(p.img, 0, 0, cv.width, cv.height);
    const show = z => { if (!z) { rect.hidden = true; return; } rect.hidden = false; Object.assign(rect.style, { left: z.x * 100 + '%', top: z.y * 100 + '%', width: z.w * 100 + '%', height: z.h * 100 + '%' }); };
    show(p.zone);
    let a = null;
    const rel = ev => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))]; };
    cv.addEventListener('pointerdown', ev => { a = rel(ev); cv.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    cv.addEventListener('pointermove', ev => { if (!a) return; const b = rel(ev); p.zone = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) }; show(p.zone); });
    cv.addEventListener('pointerup', () => { a = null; });
  }

  /* ---------- Fenêtre flottante (Chrome / Edge sur ordinateur) : reste au-dessus du live ---------- */
  let pipWin = null;
  async function openPip() {
    try {
      const w = await documentPictureInPicture.requestWindow({ width: 380, height: 620 });
      pipWin = w;
      for (const ss of [...document.styleSheets]) {
        try { const s = w.document.createElement('style'); s.textContent = [...ss.cssRules].map(r => r.cssText).join('\n'); w.document.head.appendChild(s); }
        catch (e) { if (ss.href) { const l = w.document.createElement('link'); l.rel = 'stylesheet'; l.href = ss.href; w.document.head.appendChild(l); } }
      }
      w.document.title = 'CallIt! Live';
      w.document.documentElement.dataset.theme = document.documentElement.dataset.theme;
      w.document.body.dataset.face = document.body.dataset.face;
      w.document.body.className = 'lv-pipbody';
      w.document.body.appendChild(root);
      w.addEventListener('keydown', onKey);
      w.addEventListener('pagehide', () => { pipWin = null; root = null; if (isLive()) render(); });
      app.innerHTML = `<div class="live"><div class="lv-top"><a class="iconbtn" href="#/" aria-label="Accueil">${icon('back')}</a><b class="lv-title"><span class="lv-dot"></span>Live</b><span></span></div><div class="note">Le mode Live est ouvert dans la fenêtre flottante, au-dessus de tes autres fenêtres. Ferme-la pour le ramener ici.</div></div>`;
      draw();
    } catch (e) { pipWin = null; toast('Fenêtre flottante impossible dans ce navigateur'); }
  }

  /* ---------- Événements (posés sur la fenêtre Live elle-même, pour marcher aussi dans la fenêtre flottante) ---------- */
  function bind(el) {
    // Pré-gradation : on attrape le trait le plus proche du doigt ou de la souris et on le fait glisser
    el.addEventListener('pointerdown', ev => {
      const f = ev.target.closest('.lv-pgfig'), p = st.pregrade; if (!f || !p || !p.L) return;
      const r = f.getBoundingClientRect(), pos = e => [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100];
      const [x, y] = pos(ev); let best = null, bd = 6;
      p.L.forEach((v, i) => { const d = Math.abs((i < 4 ? x : y) - v); if (d < bd) { bd = d; best = i; } });
      if (best == null) return;
      ev.preventDefault(); f.setPointerCapture(ev.pointerId);
      const ln = f.querySelector(`line[data-i="${best}"]`); if (ln) ln.classList.add('on');
      const move = e => { const v = Math.max(0, Math.min(100, pos(e)[best < 4 ? 0 : 1])); p.L[best] = v; if (ln) { if (best < 4) { ln.setAttribute('x1', v); ln.setAttribute('x2', v); } else { ln.setAttribute('y1', v); ln.setAttribute('y2', v); } } };
      const up = () => { f.removeEventListener('pointermove', move); f.removeEventListener('pointerup', up); f.removeEventListener('pointercancel', up);
        const sh = ctrShares(p.L); if (sh) { p.lr = Math.round(sh[0]); p.tb = Math.round(sh[1]); p.worst = Math.max(p.lr, 100 - p.lr, p.tb, 100 - p.tb); p.doubt = p.worst > 80; setSide(p, p.side || 'recto'); p.adjusted = true; }
        draw(); };
      f.addEventListener('pointermove', move); f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
    });
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-lv]'); if (!b || !el.contains(b)) return;
      const a = b.dataset.lv, v = b.dataset.v;
      if (a === 'close') { if (pipWin) pipWin.close(); stopShare(); location.hash = '#/'; }
      else if (a === 'hp') { if (b.disabled) return; st.hp = +v; draw(); return; }
      else if (a === 'kind') {
        const va = () => { if (!root) return; L.kind = v; saveL(); st.q = ''; st.sid = null; st.sres = null; st.scan = null; st.key = null; mount(root.parentNode); };
        // Produits pas encore lus : l'onglet attend leur fichier (0,3 s au plus) au lieu de s'ouvrir sur « Chargement… »
        if (v === 'scelles' && !SEALED) Promise.race([loadSealed(), new Promise(f => setTimeout(f, 300))]).then(va); else va();
        return;
      }
      else if (a === 'spick') { stopFollow(); st.sid = +v; st.sres = null; st.livePrice = ''; draw(); }
      else if (a === 'sclear') { stopFollow(); st.sid = null; st.sres = null; st.scan = null; const qi = el.querySelector('#lvq'); st.q = ''; if (qi) { qi.value = ''; qi.focus(); } draw(); }
      else if (a === 'sfiche') { window.focus(); location.hash = '#/scelle/' + st.sid; }
      else if (a === 'pick' && st.lot) { const x = BYKEY.get(v); if (x) { const f = st.lot.fix; if (f != null && st.lot.items[f]) Object.assign(st.lot.items[f], { key: v, alts: [], touched: true }); else st.lot.items.push({ id: ++lotId, key: v, alts: [], lang: null, cond: L.cond || 'NM' }); st.lot.fix = null; st.q = ''; const qi = el.querySelector('#lvq'); if (qi) qi.value = ''; draw(); } }
      else if (a === 'pick') { const x = BYKEY.get(v); if (x) { pick(v); st.altOk = true; draw(); } }
      else if (a === 'altok') { st.altOk = true; st.altOpen = false; draw(); }
      else if (a === 'altopen') { st.altOpen = !st.altOpen; draw(); }
      else if (a === 'ialot') aiLot();
      else if (a === 'iapg') aiPregrade();
      else if (a === 'pgduo') { const PF = st.pgFaces; if (PF && PF[v]) { st.pregrade = PF[v]; st.pgBig = true; draw(); } }
      else if (a === 'pgside') { const PF = st.pgFaces && st.pgFaces.key === st.key ? st.pgFaces : null; st.pregrade = (PF && PF[v]) || { key: st.key, side: v, empty: true }; draw(); }
      else if (a === 'pgflip') { const r = st.pregrade, PF = st.pgFaces; if (r && r.j && PF && PF.key === r.key) { const to = r.side === 'verso' ? 'recto' : 'verso', other = PF[to]; if (PF[r.side] === r) delete PF[r.side]; if (other && other !== r) { setSide(other, r.side); PF[r.side] = other; } setSide(r, to); PF[to] = r; draw(); } }
      else if (a === 'cmp') { st.cmp = true; st.cmpScore = null; try { st.cmpImg = st.shot ? colorShot() : null; } catch (e) { st.cmpImg = null; } draw(); cmpRank(); }
      else if (a === 'cmpbig') { st.cmpBig = !st.cmpBig; draw(); }
      else if (a === 'cmpclose') { st.cmp = false; draw(); }
      else if (a === 'first') { st.first = !!v; draw(); }
      else if (a === 'twin') { if (v && BYKEY.get(v)) { const lg = st.lang, fi = st.first; pick(v); st.lang = lg; st.first = fi; draw(); } }
      else if (a === 'fyear') { st.fyear = v || null; st.fset = null; st.flim = 0; draw(); }
      else if (a === 'fset') { st.fset = v || null; st.flim = 0; draw(); }
      else if (a === 'fmore') { st.flim = (st.flim || 8) + 20; draw(); }
      else if (a === 'fpromo') { st.fpromo = !st.fpromo; st.fset = null; st.fyear = null; st.flim = 0; draw(); }
      else if (a === 'pgzoom') { st.pgBig = !st.pgBig; draw(); }
      else if (a === 'pgctr') { const u = st.pregrade && st.pregrade.url; if (u && typeof baseShare === 'function') baseShare(photoEnFile(u)); else location.hash = '#/centrage'; }
      else if (a === 'pgapply') { L.graded = true; L.grader = 'PSA'; L.grade = v; saveL(); draw(); }
      // Offres d'une carte du lot (demande du 30/11/2026) : fenêtre « Voir les offres » de la fiche, déjà réglée sur l'état et la langue de la carte
      else if (a === 'lotoffres' && st.lot) { const it = st.lot.items[+v]; if (it && it.key && typeof openCmSheet === 'function') openCmSheet(it.key, it.lang, { cond: it.cond, keep: true, doc: el.ownerDocument }); }
      else if (a === 'lotdel') { st.lot.items.splice(+v, 1); st.lotCmp = null; draw(); }
      else if (a === 'lotcmp' && st.lot) { const it = st.lot.items[+v]; if (it) { st.lotCmp = +v; draw(); lotCrop(it).then(u => { it.crop = u; draw(); const el = root && root.querySelector('#lvlotcmp'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }).catch(() => {}); } }
      else if (a === 'lotcmpclose') { st.lotCmp = null; draw(); }
      else if (a === 'lotpick' && st.lot) { const it = st.lot.items[st.lotCmp]; const c = BYKEY.get(v); if (it && c) { it.key = v; it.touched = true; it.unsure = false; if (it.lang && !lvLangs(c).includes(it.lang)) it.lang = null; st.lotCmp = null; draw(); } }
      else if (a === 'lotclose') { st.lot = null; st.lotCmp = null; st.livePrice = ''; st.scan = null; draw(); }
      else if (a === 'lotfind') { const it = st.lot.items[+v]; st.lot.fix = +v; st.q = (it && it.label) || ''; const qi = el.querySelector('#lvq'); if (qi) { qi.value = st.q; qi.focus(); } draw(); }
      else if (a === 'allver') { const qi = el.querySelector('#lvq'); if (qi) { qi.value = v; qi.dispatchEvent(new Event('input', { bubbles: true })); qi.focus(); } }
      else if (a === 'v10p') { if (st.v10p === 'max') CallItMax.vu(); st.v10p = st.v10p === v ? null : v; draw(); return; }
      else if (a === 'v10pct') { CallItMax.garder(v); st.maxE = null; st.v10p = null; draw(); return; }
      else if (a === 'more') { st.more = !st.more; draw(); return; }
      else if (a === 'eu') { st.eu = st.key; st.paye = null; draw(); return; }
      else if (a === 'eufin') { st.eu = null; draw(); return; }
      else if (a === 'euok') { const c = card(); if (c) { v10Ajouter(c); st.eu = null; draw(); const box = root && root.querySelector('.lv10'); if (box && P()) P().feu(box); toast(tr('Ajoutée à ta collection')); } return; }
      else if (a === 'clear') { st.eu = null; st.v10p = null; st.livePrice = ''; st.key = null; st.scan = null; st.alts = []; const qi = el.querySelector('#lvq'); st.q = ''; if (qi) { qi.value = ''; qi.focus(); } draw(); }
      else if (a === 'raw') { L.graded = false; saveL(); draw(); }
      else if (a === 'gradee') { L.graded = true; saveL(); draw(); }
      else if (a === 'rev') { L.reverse = true; saveL(); draw(); }
      else if (a === 'norm') { L.reverse = false; saveL(); draw(); }
      else if (a === 'cond') { L.cond = v; saveL(); draw(); }
      else if (a === 'grader') { L.grader = v; saveL(); if (st.v10p === 'soc') st.v10p = null; draw(); }
      else if (a === 'grade') { L.grade = v; saveL(); draw(); }
      else if (a === 'lang') { st.lang = v; if (st.v10p === 'lang') st.v10p = null; draw(); }
      else if (a === 'custom') { st.custom = !st.custom; draw(); }
      else if (a === 'help') { st.custom = false; st.help = !helpOpen(); draw(); if (st.help) { const h = root.querySelector('.lv-help'); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
      else if (a === 'pro') { if (typeof pro === 'object' && pro && pro.payer) pro.payer().then(r => { if (r && !r.ok) toast(r.raison === 'connexion' ? 'Connecte-toi d’abord à ton compte.' : 'Paiement indisponible pour le moment : réessaie dans un moment.'); }); }
      else if (a === 'helpok') { st.help = false; if (!L.helpSeen) { L.helpSeen = true; saveL(); } draw(); const q = root.querySelector('.lv-helpbtn'); if (q) q.focus(); }
      else if (a === 'up' || a === 'down') { const i = +v, j = a === 'up' ? i - 1 : i + 1; if (L.blocks[j]) { [L.blocks[i], L.blocks[j]] = [L.blocks[j], L.blocks[i]]; saveL(); draw(); } }
      else if (a === 'wish') { const c = card(); if (c) { toggleWish(c.key); draw(); } }
      else if (a === 'add') { const c = card(); if (c) { if (pipWin) toast('Ajout depuis la fenêtre principale'); window.focus(); openItemSheet(c.key); } }
      else if (a === 'fiche') { const c = card(); if (c) { if (pipWin) { window.focus(); location.hash = '#/carte/' + encodeURIComponent(c.key); } else location.hash = '#/carte/' + encodeURIComponent(c.key); } }
      else if (a === 'pip') openPip();
      else if (a === 'start') openPip().then(() => { if (!scr) share(); });
      else if (a === 'share') share();
      else if (a === 'stop') stopShare();
      else if (a === 'grab') grab();
      else if (a === 'zone') { frame().then(f => { if (!f) { toast('Écran non disponible : reconnecte-le'); return; } st.picking = { img: f, zone: L.zone }; draw(); }); }
      else if (a === 'zoneok' && st.picking && st.picking.kind === 'bid') { const z = st.picking.zone; st.picking = null; if (z && z.w > 0.005 && z.h > 0.005) { L.bidZone = z; saveL(); startFollow(); } else draw(); }
      else if (a === 'zoneok') { const z = st.picking && st.picking.zone; if (z && z.w > 0.02 && z.h > 0.02) { L.zone = z; saveL(); } st.picking = null; draw(); toast('Zone enregistrée'); }
      else if (a === 'follow') { if (!L.bidZone || v === 'zone') { frame().then(f => { if (!f) { toast('Écran non disponible : reconnecte-le'); return; } stopFollow(); st.picking = { img: f, zone: L.bidZone, kind: 'bid' }; draw(); root.querySelector('.lv-zone') && root.querySelector('.lv-zone').scrollIntoView({ block: 'nearest' }); }); } else startFollow(); }
      else if (a === 'iasave') { const i = el.querySelector('#lviakey'); const k = i && i.value.trim(); if (k) { iaKey(k); toast('Clé gardée sur cet appareil seulement'); } draw(); }
      else if (a === 'iamod') { ls(IA_MODEL_K, v || null); toast(tr(v === 'opus' ? 'Lecture experte : la plus fine, environ 2 à 4 centimes chacune' : v ? 'Lecture précise : lit mieux, environ 1 centime chacune' : 'Lecture rapide : environ 0,05 centime chacune')); draw(); }
      else if (a === 'iaclear') { iaKey(null); toast('Clé effacée de cet appareil'); draw(); }
      else if (a === 'ia') aiScan();
      else if (a === 'iaset') { st.iaSet = !st.iaSet; draw(); }
      else if (a === 'unfollow') { stopFollow(); draw(); }
      else if (a === 'zoneall') { L.zone = null; saveL(); st.picking = null; draw(); }
      else if (a === 'zonecancel') { st.picking = null; draw(); }
    });
    el.addEventListener('focusout', () => { if (st.redraw) { st.redraw = false; setTimeout(() => { const f = document.activeElement; if (!(f && f.tagName === 'INPUT' && root && root.contains(f))) draw(); }, 0); } });
    el.addEventListener('input', ev => {
      const t = ev.target;
      if (t.id === 'lvq' && /^(ia on|ia off)$/i.test(t.value.trim())) { /* même effet que #/live?ia=1 / ?ia=0, utile dans l'appli où on ne tape pas d'adresse */
        const on = /on$/i.test(t.value.trim()); if (on) ls(IA_FLAG, '1'); else { ls(IA_FLAG, null); ls(IA_KEY, null); }
        st.q = ''; toast(on ? 'Lecture de test affichée sur cet appareil' : 'Lecture de test cachée et clé effacée'); draw(); return;
      }
      if (t.id === 'lvq') { st.q = t.value; st.fset = null; st.fyear = null; st.fpromo = false; st.flim = 0; st.key = null; st.sid = null; st.sres = null; st.results = []; st.scan = null; st.alts = []; clearTimeout(tq); tq = setTimeout(draw, 120); }
      else if (t.id === 'lvlp' || t.id === 'lvpct' || t.id === 'lvmax') {
        if (t.id === 'lvlp') st.livePrice = t.value; else if (t.id === 'lvmax') { const n = parseNum(t.value); st.maxE = n > 0 ? { k: st.key, v: fromUserToEur(n) } : null; if (n > 0) CallItMax.vu(); } else if (CallItMax.garder(t.value)) st.maxE = null;
        const [ref, range] = st.ref || [], box = el.querySelector('#lv-verdict'), mv = el.querySelector('#lv-maxv');
        if (box) box.innerHTML = el.querySelector('.lv10') ? v10Verdict() : verdictHtml(ref, range); if (mv) mv.textContent = maxE(ref) ? eur(maxE(ref)) : '—';
      }
    });
    el.addEventListener('change', ev => {
      const t = ev.target;
      if ((t.id === 'lvcam' || t.id === 'lvshot') && t.files[0]) { const f = t.files[0]; t.value = ''; fileToImage(f).then(img => readImage(img, null)).catch(() => toast('Image illisible')); }
      else if (t.dataset.lvf === 'fyear') { st.fyear = t.value || null; st.fset = null; st.flim = 0; draw(); }
      else if (t.dataset.lvf === 'fset') { st.fset = t.value || null; st.flim = 0; draw(); }
      else if (t.dataset.lvsel && st.lot) { const it = st.lot.items[+t.dataset.i]; if (it) { const k = t.dataset.lvsel; it.touched = true; if (k === 'ver') { it.key = t.value; const c = BYKEY.get(t.value); if (it.lang && !(c && lvLangs(c).includes(it.lang))) it.lang = null; } else if (k === 'cond') { it.cond = t.value; it.iaCond = false; } else if (k === 'lang') it.lang = t.value || null; draw(); } }
      else if (t.dataset.lvBlock) { const b = L.blocks.find(x => x[0] === t.dataset.lvBlock); if (b) { b[1] = t.checked; saveL(); } }
      else if (t.dataset.lvCompact) { L.compact = t.checked; saveL(); draw(); }
    });
    el.addEventListener('submit', ev => {
      if (!ev.target.dataset.lvForm) return; ev.preventDefault();
      if (ev.target.dataset.lvForm === 'ia') { const k = ev.target.querySelector('input').value.trim(); if (k) { iaKey(k); toast('Clé gardée sur cet appareil seulement'); draw(); } return; }
      if (sealedMode()) { const r = sealedFind(st.q.trim()); if (r[0]) { st.sid = r[0].id; draw(); ev.target.querySelector('input').blur(); } return; }
      const r = find(st.q.trim()); if (r[0]) { pick(r[0].key); ev.target.querySelector('input').blur(); }
    });
    // Images : essaie la langue suivante si l'image manque (comme dans le reste de l'appli, aussi dans la fenêtre flottante)
    el.addEventListener('error', ev => {
      const img = ev.target; if (!(img instanceof (img.ownerDocument.defaultView || window).HTMLImageElement) || !img.dataset.key || !pipWin) return;
      const order = img.dataset.order.split(','), next = order[order.indexOf(img.dataset.lang) + 1], c = BYKEY.get(img.dataset.key);
      if (next && c) { img.dataset.lang = next; img.src = imgUrl(c, next, img.dataset.q); } else img.remove();
    }, true);
  }
  let tq;
  // Raccourcis clavier : Espace = lire l'écran, / = chercher, Échap = autre carte
  function onKey(ev) {
    if (!root || !isLive()) return;
    const t = ev.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
    if (ev.key === '/' && !typing) { ev.preventDefault(); const q = root.querySelector('#lvq'); if (q) q.focus(); }
    else if (ev.key === ' ' && !typing && scr) { ev.preventDefault(); if (iaMain()) aiScan(); else grab(); }
    else if (ev.key === 'Escape' && st.key) { st.key = null; draw(); }
  }
  window.addEventListener('keydown', onKey);

  /* ---------- Pour la bulle Android (bulle.js) : recherche et cote, sans dupliquer le calcul ---------- */
  window.CallItLiveAPI = {
    find, liveMatch, setDit, alertOf, basePrice,
    /* « Lire le live » de la bulle (bulle.js, 10/12/2026) : la même lecture que « Scanner » (carte repérée et redressée,
       dessin, puis nom et numéro lus si le dessin ne suffit pas), sans rien afficher. src : image ou canvas de l'écran.
       o.dessin : résultat de CallItEmpreinte.match déjà calculé sur cette image (évite de le refaire).
       Renvoie { results, sure, via: 'dessin' | 'texte', best, gap } ou null. */
    // Lecture IA possible (clé de l'appareil, ou lectures offertes du compte par le relais) ; relance la vérification du compte
    iaPret() { relayCheck(false); return iaOn() && !!iaAuth(); },
    async lireCarte(src, o = {}) {
      await waitOcr(); ocrBusy = true;
      try {
        // Écran de téléphone en hauteur : sans le haut (barre du vendeur, bulle) ni le bas (chat, enchère), la carte du vendeur
        // prend plus de place dans l'image, et le repérage se trompe moins
        let src2 = src; const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
        if (o.ecran !== false && sh > sw * 1.6) { const c = document.createElement('canvas'), y0 = Math.round(sh * 0.1), hh = Math.round(sh * 0.7); c.width = sw; c.height = hh; c.getContext('2d').drawImage(src, 0, y0, sw, hh, 0, 0, sw, hh); src2 = c; }
        let lu = src2; const u = await cardZoom(src2); if (u) lu = await loadImg(u);
        const vue = !!u;
        let im0 = window.CallItEmpreinte && CallItEmpreinte.on() ? await CallItEmpreinte.match(zoneColor(lu, null)).catch(() => null) : null;
        if (im0 && im0.sure && im0.group && im0.group.length === 1 && im0.best <= 40 && im0.gap >= 16) return { results: [im0.group[0]], sure: true, via: 'dessin', best: im0.best, gap: im0.gap, vue };
        // Dessin sûr mais plusieurs éditions au même dessin (réimpression, autre langue) : la carte est trouvée ; le texte lu
        // (s'il l'est) choisit seulement l'édition. Banc d'essai du 10/12 : le texte, flou en live, faisait perdre ces cartes.
        let dessinSur = !!(im0 && im0.sure && im0.group && im0.group.length);
        // Pas sûr : la carte est peut-être mal repérée (main, toploader, boîtier). On la cherche dans l'écran (empreinte.js chercher)
        let ch = null;
        if (!dessinSur && o.chercher !== false && window.CallItEmpreinte && CallItEmpreinte.chercher) {
          ch = await CallItEmpreinte.chercher(src2).catch(() => null);
          if (ch && ch.sure && ch.group && ch.group.length === 1) return { results: [ch.group[0]], sure: true, via: 'dessin', best: ch.best, gap: ch.gap, vue, cherche: true };
          if (ch && ch.sure && ch.group && ch.group.length) { im0 = ch; dessinSur = true; }
        }
        const w = await getOcr(); ocrReady = true;
        const cv = prep(lu, null);
        let text = ((await w.recognize(cv)).data.text || '');
        let m = liveMatch(text);
        if (!numHit(m)) {
          try {
            await w.setParameters({ tessedit_char_whitelist: '0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', tessedit_pageseg_mode: '11' });
            text += '\n' + ((await w.recognize(bottomBand(cv))).data.text || ''); m = liveMatch(text);
          } catch (e) { /* 1re lecture gardée */ }
          finally { try { await w.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' }); } catch (e) {} }
        }
        const nh = numHit(m);
        m = withDrawing(m, im0);
        const r0 = m.results[0];
        // Sûre : le dessin l'a choisie (m.dessin), ou le numéro lu est le sien et aucune autre carte proposée ne le porte
        let sure = !!r0 && (!!m.dessin || (nh && m.results.filter(c => c.numN === r0.numN).length === 1));
        if (dessinSur && !(r0 && im0.group.includes(r0))) { m = Object.assign({}, m, { results: [...im0.group, ...m.results.filter(c => !im0.group.includes(c))], dessin: true }); sure = true; }
        else if (dessinSur) { sure = true; m = Object.assign({}, m, { dessin: true }); }
        return { results: m.results.slice(0, 10), sure, via: m.dessin ? 'dessin' : 'texte', best: im0 ? im0.best : null, gap: im0 ? im0.gap : null, num: nh, vue };
      } catch (e) { return null; }
      finally { ocrBusy = false; }
    },
    // Cote avec un état, une langue et la version reverse donnés (carte non gradée)
    estimer(c, o) {
      const sv = [L.cond, L.graded, L.reverse, st.lang, st.first];
      L.cond = o.cond || 'NM'; L.graded = false; L.reverse = !!o.reverse; st.lang = o.lang || null; st.first = false; // l'édition cochée dans le Live ne compte que là
      try { return estimate(c); } finally { [L.cond, L.graded, L.reverse, st.lang, st.first] = sv; }
    },
  };

  /* ---------- Capture partagée vers CallIt! (téléphone) ----------
     Sur téléphone, le live tourne dans l'appli eBay : l'appli ne peut pas lire cet écran. L'utilisateur fait une capture
     d'écran et la « partage » vers CallIt! ; si le Mode Live est ouvert, la capture est lue ici au lieu du centrage. */
  const baseShare = window.CallItCentrage;
  window.CallItCentrage = blob => {
    if (!blob) return;
    // Live ouvert, ou ouvert il y a moins de 15 min (Android a pu relancer l'appli entre-temps)
    let recent = false; try { recent = Date.now() - (+localStorage.getItem('callit.liveAt') || 0) < 15 * 60 * 1000; } catch (e) {}
    if (!isLive() && !recent) return baseShare && baseShare(blob);
    const f = blob instanceof File ? blob : new File([blob], 'capture.jpg', { type: blob.type || 'image/jpeg' });
    if (!isLive()) location.hash = '#/live';
    let n = 0;
    (function go() { if (!root) { if (++n < 50) setTimeout(go, 100); return; } fileToImage(f).then(img => readImage(img, null)).catch(() => toast('Image illisible')); })();
  };

  /* ---------- Branchement dans l'appli ---------- */
  const isLive = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] === 'live');
  BESOINS.push(h => /^#\/live\b/.test(h) && sealedMode() && !SEALED && loadSealed()); // ouvert sur « Scellés » : tout arrive ensemble (app/scelles.js)
  // Lu par maj.js et app/indices.js : pas de rechargement automatique (nouvelle version du site) pendant un live
  window.callitBusy = () => !!(pipWin || scr || isLive());
  const LIVE_ICON = '<span class="lv-dot"></span>';
  ecran(function () {
    if (DB && isLive()) {
      try { localStorage.setItem('callit.liveAt', String(Date.now())); } catch (e) {}
      document.title = tr('Live · CallIt!');
      if (pipWin) { draw(); return true; }
      if (root && app.contains(root)) { draw(); return true; }
      mount(app); setTimeout(() => { const q = root && root.querySelector('#lvq'); if (q && !st.key && matchMedia('(pointer:fine)').matches) q.focus(); }, 0);
      return true;
    }
    if (root && !pipWin) root = null;
    return () => { // une fois l'écran dessiné
      // Accès au mode Live : un bouton « Live » dans l'en-tête de l'accueil et de la recherche
      const r = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
      if (DB && S.face && (r === '' || r === 'recherche')) {
        // Sur l'accueil, le Mode Live est dans le menu (17/12/2026, test avec 6 profils)
        const bar = r === 'recherche' && app.querySelector('.top .row'); if (bar && !bar.querySelector('.lv-entry')) bar.insertAdjacentHTML('afterbegin', `<a class="chip lv-entry" href="#/live" title="Mode Live : la cote en une seconde pendant un live">${LIVE_ICON}Live</a>`);
      }
    };
  });
})();
