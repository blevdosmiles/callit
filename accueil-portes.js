/* CallIt! · Le haut de l'accueil (26/12/2026, maquettes v1 à v12, fil « Donner envie de cliquer sur l'accueil »).
   Plus de barre de recherche ni de tuiles : on vient pour scanner, regarder des cartes ou jouer. Dans l'ordre :
   - téléphone : le scan peu haut, les cartes en hausse en grand, puis les IR et SIR à saisir, le quiz et le bloc du jour ;
   - ordinateur : le scan et « Une enchère en vue ? », les IR et SIR, les cartes en hausse, puis le quiz et le bloc du jour côte à côte.
   Règles : les titres sont DANS les blocs ; rien d'inventé (le scan montre une démonstration, jamais une note ni un défaut ; le taux de
   réussite du quiz ne s'affiche qu'avec assez de vraies réponses) ; le plus important est que ce soit fluide : une seule nébuleuse
   animée par bloc du haut, ailleurs une image qui glisse ; tout ce qui bouge s'arrête hors de l'écran.
   Lu AVANT les fichiers de app/ : ses fonctions ne servent qu'une fois l'appli prête (homeTop dans app/accueil.js appelle CallItPortes.haut).
   Les clics et les blocs vus sont comptés (GoatCounter, accueil/vu-… et accueil/clic-…) : dans quelques semaines, on garde ce qui plaît. */
(() => {
  'use strict';
  const etape = n => { if (window.CallItEtape) CallItEtape(n); };
  const calme = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const jourN = () => Math.floor(Date.now() / 864e5); // le même jour pour tout le monde (UTC), comme le défi du quiz
  const h32 = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
  // Le même tirage pour tout le monde : le plus petit « hash(graine + jour + élément) ». Ajouter ou retirer un élément ne change presque rien.
  const idDe = x => (x && typeof x === 'object' ? x.key || x.name || x.user_id || (Array.isArray(x) ? x[0].key + x[1] : '') : x);
  function tire(l, graine) { let m = null, bas = Infinity; for (const x of l) { const h = h32(graine + '|' + jourN() + '|' + idDe(x)); if (h < bas) { bas = h; m = x; } } return m; }
  const neb = n => `<img class="acp-nb" src="${surSite('accueil/neb-' + n + '.webp')}" alt="" aria-hidden="true" decoding="async">`;
  const carte = c => cimg(c, { big: true, eager: true });
  const lienCarte = c => '#/carte/' + encodeURIComponent(c.key);

  /* ---------- Compteurs partagés (cloudflare/compte-jour.js) : réponses à la question du jour et votes ---------- */
  const comptes = new Map(); // clé → { a, b } ou null
  function lireCompte(cle, puis) {
    if (comptes.has(cle)) { const v = comptes.get(cle); if (v) puis(v); return; }
    comptes.set(cle, null);
    fetch(SHARE_API + '/api/jour?c=' + cle).then(r => (r.ok ? r.json() : null)).then(v => { if (v && v.a >= 0) { comptes.set(cle, v); puis(v); } }).catch(() => {});
  }
  const compter = (cle, v) => fetch(SHARE_API + '/api/jour', { method: 'POST', body: JSON.stringify({ c: cle, v }) }).then(r => (r.ok ? r.json() : null)).then(x => { if (x && x.a >= 0) comptes.set(cle, x); return x && x.a >= 0 ? x : null; }).catch(() => null);
  const jourUTC = () => new Date().toISOString().slice(0, 10);
  const cle = (t, l) => `${t}-${jourUTC()}-${GAME}-${h32(l.map(c => c.key).sort().join()).toString(36).padStart(4, '0')}`;
  const cleQuiz = () => cle('q', window.CallItQuiz.question() || []);
  let cleVote = ''; // celle des deux cartes affichées

  /* ---------- 1. Scanner ---------- */
  const GRIS = (cl, n = 1) => `<div class="sk ${cl}" aria-hidden="true"></div>`.repeat(n);
  let CADRES = null;
  // Le cadre imprimé d'une carte : [gauche, haut, droite, bas] en % de l'image, mesuré sur l'image (scan-cadres.js)
  function cadreDe(c) {
    if (!c || !/^en:/.test(c.key) || !window.CALLIT_CADRES) return null;
    if (!CADRES) { CADRES = new Map(); for (const [s, l] of Object.entries(window.CALLIT_CADRES)) for (const x of l.split('|')) { const [n, ...v] = x.split(' '); CADRES.set('en:' + s + ':' + n, v.map(y => y / 100)); } }
    return CADRES.get(c.key) || null;
  }
  function scan(attente) {
    const c = attente ? null : scanDayCard();
    const coeur = c ? heartBtn(c.key).replace('class="heart', 'class="heart scd-heart') : '';
    return `<div class="scd-box"><a class="scd" href="#/scanner" data-scneuf aria-label="${esc(tr('Scanne ta carte'))}"><div class="t5-st scd-st"><div class="aa-bg" aria-hidden="true"></div>
      ${c ? `<div class="scd-cw" aria-hidden="true" data-key="${esc(c.key)}" data-nm="${esc(cardName(c))}" data-set="${esc(setName(c.set) + ' · ' + numLabel(c))}" data-px="${esc(eurC(price(c)))}">${cimg(c, { big: true, eager: true, force: isVintage(c) ? 'en' : undefined })}<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></div>` : ''}
      <div class="scd-tx"><b>${tr('Scanne ta carte')}</b></div><span class="scd-act"><span class="scd-go">${icon('camera', 18)}${tr('Scanner')}</span></span></div></a>${coeur}</div>`;
  }

  /* L'animation du scan, 19 s en boucle, copiée sur le vrai Scanner (26/12 : « c'est pas vraiment ça le scan ») : une petite loupe lit
     le nom, l'illustration et le numéro, la carte se retourne, une coche la valide, son nom, sa série et sa cote arrivent. Ensuite ses bords
     et son cadre sont mesurés, une loupe suit le tour, une lumière rasante passe sur la surface et le résultat de l'analyse se pose : le
     centrage est mesuré sur l'image, le reste est celui d'une carte sans défaut (« Exemple » écrit à côté, retiré le 27/12). */
  const D = 18950, CALME = 1200; // la carte reste d'abord immobile, puis le scan commence toujours par le début (26/12 : « le scan a l'air de commencer trop tôt »)
  let repere = null; // une animation en cours : si l'accueil se redessine, la suivante reprend au même endroit
  const vus = new Map(); // élément suivi → ses animations, en pause hors de l'écran
  const oeil = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    const l = vus.get(e.target); if (!l) return; if (!e.target.isConnected) { l.forEach(a => a.cancel()); vus.delete(e.target); oeil.unobserve(e.target); return; }
    l.forEach(a => (e.isIntersecting ? a.play() : a.pause()));
  })) : null;
  function animerScan(cw) {
    if (cw.dataset.anim || calme() || !cw.animate || app.dataset.apercu) return;
    const im = cw.querySelector('.cimg img'); if (!im) return;
    // Magic, One Piece… : l'image vide d'attente (1 px, app/images.js IMG_VIDE) n'est pas la carte. La loupe et le gros plan restaient vides (29/12/2026)
    if (!im.complete || im.naturalWidth < 8) { if (!cw.dataset.attend) { cw.dataset.attend = '1'; const f = () => { if (im.naturalWidth < 8) return; im.removeEventListener('load', f); animerScan(cw); }; im.addEventListener('load', f); } return; }
    if (!cw.offsetWidth) return;
    cw.dataset.anim = '1';
    const st = cw.closest('.scd-st'), src = im.currentSrc || im.src, L = cw.offsetWidth, H = cw.offsetHeight, petit = L < 100, c = BYKEY.get(cw.dataset.key), cadre = cadreDe(c), liste = [];
    const E0 = 'cubic-bezier(.3,.8,.3,1)', E1 = 'cubic-bezier(.5,0,.2,1)';
    const kf = (e, l) => liste.push(e.animate(l.map(([t, o]) => ({ offset: t / D, easing: E0, ...o })), { duration: D, iterations: Infinity }));
    const mk = (cl, css, html) => { const e = document.createElement('span'); e.className = 'acx ' + cl; Object.assign(e.style, css || {}); if (html) e.innerHTML = html; cw.append(e); return e; };
    const vis = (e, a, b, t0 = 'none', t1 = 'none') => kf(e, [[0, { opacity: 0, transform: t0 }], [a, { opacity: 0, transform: t0 }], [a + 350, { opacity: 1, transform: t1 }], [b, { opacity: 1, transform: t1 }], [b + 300, { opacity: 0, transform: t1 }], [D, { opacity: 0, transform: t1 }]]);
    const penche = getComputedStyle(cw).getPropertyValue('--penche').trim() || '5deg', pose = (tour, inc) => ({ transform: `perspective(700px) rotateY(${tour}deg) rotate(${inc})` });
    // la carte se redresse ; une fois lue, elle se retourne sur son image, comme au Scanner
    kf(cw, [[0, pose(0, penche)], [600, pose(0, penche)], [1100, pose(0, '0deg')], [3300, { ...pose(0, '0deg'), easing: 'cubic-bezier(.5,0,.9,.6)' }], [3580, pose(90, '0deg')], [3580, pose(-90, '0deg')], [3900, pose(0, '0deg')], [17650, pose(0, '0deg')], [18350, pose(0, penche)], [D, pose(0, penche)]]);
    cw.querySelectorAll(':scope > i').forEach(e => kf(e, [[0, { opacity: 1 }], [600, { opacity: 1 }], [900, { opacity: 0 }], [17650, { opacity: 0 }], [18350, { opacity: 1 }], [D, { opacity: 1 }]]));
    // la petite loupe ronde lit le nom, l'illustration puis le numéro, aux mêmes endroits que celle du Scanner (scanner-carte.js, CYC)
    const lz = petit ? 42 : 68, zo = 2.4, lo = mk('acx-lo', { width: lz + 'px', height: lz + 'px' }, '<u></u>'), li = lo.firstChild;
    Object.assign(li.style, { width: L * zo + 'px', height: H * zo + 'px', backgroundImage: `url("${src}")` });
    const la = (x, y, k) => ({ transform: `translate(${(x * L - lz / 2).toFixed(1)}px,${(y * H - lz / 2).toFixed(1)}px) scale(${k})`, easing: E1 }), dans = (x, y) => ({ transform: `translate(${(lz / 2 - x * L * zo).toFixed(1)}px,${(lz / 2 - y * H * zo).toFixed(1)}px)`, easing: E1 });
    const NOM = [.3, .09], DESSIN = [.5, .34], NUM = [.8, .925];
    kf(lo, [[0, { ...la(...NOM, 0), opacity: 0 }], [1100, { ...la(...NOM, 0), opacity: 1 }], [1350, { ...la(...NOM, 1), opacity: 1 }], [1750, { ...la(...NOM, 1), opacity: 1 }], [2050, { ...la(...DESSIN, 1), opacity: 1 }], [2350, { ...la(...DESSIN, 1), opacity: 1 }], [2650, { ...la(...NUM, 1), opacity: 1 }], [3050, { ...la(...NUM, 1), opacity: 1 }], [3300, { ...la(...NUM, 0), opacity: 1 }], [3310, { ...la(...NUM, 0), opacity: 0 }], [D, { ...la(...NUM, 0), opacity: 0 }]]);
    kf(li, [[0, dans(...NOM)], [1750, dans(...NOM)], [2050, dans(...DESSIN)], [2350, dans(...DESSIN)], [2650, dans(...NUM)], [D, dans(...NUM)]]);
    vis(mk('acx-ok', {}, '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12"/><path d="M7 12.4l3.3 3.3L17.2 8.6"/></svg>'), 3900, 5750, 'scale(0)');
    // blanc = bord de la carte, vert = cadre imprimé (« Vérifier le centrage ») ; ils arrivent de l'extérieur
    const traits = [['v', 0, 'o'], ['v', 100, 'o'], ['h', 0, 'o'], ['h', 100, 'o']];
    if (cadre) traits.push(['v', cadre[0], 'n'], ['v', 100 - cadre[2], 'n'], ['h', cadre[1], 'n'], ['h', 100 - cadre[3], 'n']);
    traits.forEach(([o, x, cl], i) => { const e = mk('acx-l ' + o + ' ' + cl, o === 'v' ? { left: x + '%' } : { top: x + '%' }), q = x < 50 ? -1 : 1; vis(e, 5900 + i * 150 + (i > 3 ? 150 : 0), 9600, o === 'v' ? `translate(${q * 22}px,0)` : `translate(0,${q * 22}px)`); });
    let centrage = '', pire = 0;
    if (cadre) {
      const mm = v => F('{0} mm', v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
      [[7350, cadre[0] * .63, 'g'], [7600, cadre[2] * .63, 'd'], [7850, cadre[1] * .88, 'ha'], [8100, cadre[3] * .88, 'ba']].forEach(([t, v, cote]) => vis(mk('acx-m ' + cote, {}, '<b>' + esc(mm(v)) + '</b>').firstChild, t, 9600, 'scale(.7)'));
      const g = Math.round(100 * cadre[0] / (cadre[0] + cadre[2])); centrage = Math.max(g, 100 - g) + '/' + Math.min(g, 100 - g);
      const b = Math.round(100 * cadre[1] / (cadre[1] + cadre[3])); pire = Math.max(g, 100 - g, b, 100 - b);
    }
    // la loupe : elle part de la carte entière, suit le tour coin après coin et ressort
    const Z = petit ? 4.2 : 3.4, qw = petit ? (st.clientWidth < 326 ? 116 : 140) : 188, qh = petit ? 132 : 208;
    const lp = mk('acx-z', { width: qw + 'px', height: qh + 'px', margin: `${-qh / 2}px 0 0 ${-qw / 2}px` }, '<u><svg viewBox="0 0 630 880" preserveAspectRatio="none"><rect x="2" y="2" width="626" height="876" rx="29" pathLength="1000"/></svg></u><i></i><i></i><i></i><i></i>'), u = lp.firstChild;
    Object.assign(u.style, { width: L * Z + 'px', height: H * Z + 'px', backgroundImage: `url("${src}")` });
    const vue = (x, y, s) => `translate(${(qw / 2 - L * Z * s * x / 100).toFixed(1)}px,${(qh / 2 - H * Z * s * y / 100).toFixed(1)}px) scale(${s})`, loin = vue(50, 50, 1 / Z);
    kf(lp, [[0, { opacity: 0 }], [9700, { opacity: 0 }], [9950, { opacity: 1 }], [13200, { opacity: 1 }], [13450, { opacity: 0 }], [D, { opacity: 0 }]]);
    kf(u, [[0, { transform: loin }], [9850, { transform: loin, easing: E1 }], [10500, { transform: vue(12, 9, 1) }], [10750, { transform: vue(12, 9, 1), easing: E1 }], [11350, { transform: vue(88, 9, 1) }], [11550, { transform: vue(88, 9, 1), easing: E1 }], [12150, { transform: vue(88, 91, 1) }], [12350, { transform: vue(88, 91, 1), easing: E1 }], [12750, { transform: vue(12, 91, 1), easing: E1 }], [13250, { transform: loin }], [D, { transform: loin }]]);
    kf(u.querySelector('rect'), [[0, { strokeDashoffset: 1000, easing: 'linear' }], [10150, { strokeDashoffset: 1000, easing: 'cubic-bezier(.4,0,.3,1)' }], [12850, { strokeDashoffset: 0 }], [D, { strokeDashoffset: 0 }]]);
    const lu = mk('acx-s', {}, '<b></b>');
    kf(lu, [[0, { opacity: 0 }], [13300, { opacity: 0 }], [13550, { opacity: 1 }], [14250, { opacity: 1 }], [14500, { opacity: 0 }], [D, { opacity: 0 }]]);
    kf(lu.firstChild, [[0, { transform: 'translateX(-22%)' }], [13350, { transform: 'translateX(-22%)', easing: 'cubic-bezier(.35,0,.45,1)' }], [14450, { transform: 'translateX(22%)' }], [D, { transform: 'translateX(22%)' }]]);
    // ce que le scan lit, à côté de la carte
    const tx = document.createElement('div'); tx.className = 'acx-t'; tx.setAttribute('aria-hidden', 'true');
    const etat = [[3800, 5700], [8400, 9650, centrage ? 'Centrage' : '', centrage || tr('Bords de la carte'), centrage ? '' : 'n'], [9950, 13100, 'État', tr('Coins et bords'), 'n s1'], [13400, 14200, 'État', tr('Surface'), 'n s1']];
    // d'abord la carte reconnue : son nom, sa série et son numéro, sa cote, l'un après l'autre comme au Scanner
    tx.innerHTML = `<div class="id"><b>${esc(cw.dataset.nm)}</b><small>${esc(cw.dataset.set)}</small><b class="p">${esc(cw.dataset.px)}</b></div>` + etat.slice(1).map(([, , k, v, cl]) => `<div class="${cl}">${k ? `<small>${esc(tr(k))}</small>` : ''}<b>${esc(v)}</b></div>`).join('');
    st.append(tx); if (tx.firstChild.firstChild.offsetHeight > 24) tx.firstChild.classList.add('nom-2'); // nom sur deux lignes : la série sur une seule, au-dessus du bouton
    etat.forEach(([a, b], i) => vis(tx.children[i], a, b, 'translateY(6px)'));
    [...tx.firstChild.children].forEach((e, i) => vis(e, 3850 + i * 160, 6200, 'translateY(8px) scale(.9)'));
    // le résultat : la note CallIt! (29/12/2026 : plutôt que « PSA »), puis les quatre notes sur 10 de « Vérifier une annonce » (grille Beckett, annonce-etat.js), ligne après ligne
    const note = pire && PSA_CTR.find(x => pire <= x[1]);
    if (note) {
      const re = document.createElement('div'); re.className = 'acx-r'; re.setAttribute('aria-hidden', 'true');
      re.innerHTML = `<p><b>${note[0]}</b><small>${esc(tr('Note CallIt!'))}</small></p>` + [['ctr', 'Centrage', bgsCentrage(pire, null)], ['coins', 'Coins', 10], ['bords', 'Bords', 10], ['surface', 'Surface', 10]].map(([p, k, v]) => `<div>${CTR_PICTO[p]}<span>${esc(tr(k))}</span><i>${v.toLocaleString(LOCALE)}<small>/10</small></i></div>`).join('');
      st.append(re); vis(re, 14450, 17550, 'translateY(8px) scale(.96)');
      // sur téléphone, le résultat prend la place de la carte : elle s'efface dessous, on ne voit que la nébuleuse à travers le verre
      if (petit) kf(cw, [[0, { opacity: 1 }], [14450, { opacity: 1 }], [14800, { opacity: 0 }], [17600, { opacity: 0 }], [17900, { opacity: 1 }], [D, { opacity: 1 }]]);
      re.querySelectorAll('i').forEach((e, i) => vis(e, 14900 + i * 220, 18150, 'scale(.5)'));
    }
    // l'accueil se redessine quand des données arrivent : l'animation reprend où elle en était
    const t = repere && repere.currentTime != null ? repere.currentTime : -CALME;
    liste.forEach(a => { a.currentTime = t < 0 ? t : t % D; });
    repere = liste[0];
    vus.set(st, liste); if (oeil) oeil.observe(st);
  }

  /* ---------- 2. Une enchère en vue ? (ordinateur seulement : sur téléphone, « les gens iront pas naturellement », 26/12) ---------- */
  function enchere() {
    const c = (PKM && BYKEY.get('en:ecard3:H09')) || (typeof vrCartes === 'function' && vrCartes(3)[1]) || null;
    return `<section class="acp-e" data-acp="enchere">${neb('enchere')}<b class="acp-t">${tr('Une enchère en vue ?')}</b>${c ? `<div class="acp-ec" aria-hidden="true">${carte(c)}</div>` : ''}
      <div class="acp-a"><a class="acp-go" href="#/annonce">${tr('Vérifier')}</a><a class="acp-lv" href="#/live"><i aria-hidden="true"></i>Mode Live</a></div></section>`;
  }

  /* ---------- 3. IR et SIR à saisir : « pousser à la chasse » (26/12). Un nouveau tirage à chaque visite et à la demande. ---------- */
  const N_AR = 5, estSar = c => rar(c) === 'Special illustration rare';
  let AR = null, melee = 0; // { sig, ordre: les cartes mélangées, at }
  // Retour sur l'accueil : les cartes déjà à l'écran (accueil gardé, demarrage.js) sont le tirage de cette visite. Un autre tirage les
  // remplaçait deux secondes plus tard par des places vides, le temps de charger ses images (30/12/2026 : « l'affichage un peu long »).
  const arGardees = () => [...document.querySelectorAll('#app .acr[data-acp="ar"] .ar-k')].map(k => { try { return BYKEY.get(decodeURIComponent(k.getAttribute('href').replace('#/carte/', ''))); } catch (e) { return null; } }).filter(Boolean);
  function arLot() {
    if (!PKM) return null;
    const sig = GAME + '|' + CARDS.length + '|' + userCur() + '|' + (typeof IMGS !== 'undefined' && IMGS ? 1 : 0);
    if (!AR || AR.sig !== sig) {
      const l = CARDS.filter(c => !c.x && PRESETS.petitprix.test(c) && !isHidden(c) && hasImg(c)), garde = AR ? AR.vues : arGardees(); if (!melee) melee = 1 + Math.floor(Math.random() * 1e9);
      const a = l.map(c => [h32(melee + '|' + c.key), c]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      const encore = (garde || []).filter(c => l.includes(c)); // des données viennent d'arriver : les cartes affichées restent les mêmes
      // Deux SIR par tirage de cinq (26/12 : « y a des SIR pas cher aussi »), la première au milieu des trois cartes du téléphone
      const reste = a.filter(c => !encore.includes(c)), sar = reste.filter(estSar), simple = reste.filter(c => !estSar(c)), ordre = encore.slice(0, N_AR);
      while (sar.length >= 2 && simple.length >= 3) ordre.push(simple.pop(), sar.pop(), simple.pop(), simple.pop(), sar.pop());
      AR = { sig, ordre, at: 0, vues: null };
    }
    if (AR.ordre.length < N_AR * 2) return null;
    if (!AR.vues) AR.vues = AR.ordre.slice(0, N_AR);
    return AR.vues;
  }
  const arSuite = () => { AR.at = (AR.at + N_AR) % AR.ordre.length; const l = []; for (let i = 0; i < N_AR; i++) l.push(AR.ordre[(AR.at + i) % AR.ordre.length]); return l; };
  const arTexte = c => `<em>${esc(cardName(c))}</em><b>${estSar(c) ? '<i class="ar-sa">SIR</i>' : ''}${eurC(price(c))}</b>`;
  const FLECHES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4L20 15M20 20v-5h-5"/></svg>';
  const arCarte = c => `<a class="ar-k" href="${lienCarte(c)}"><span class="ar-ro"><span class="ar-fa">${carte(c)}</span><img class="ar-bk" src="${surSite('img/dos-callit.webp')}" alt=""></span><span class="ar-lg"><span class="ar-l">${arTexte(c)}</span></span></a>`;
  // Accueil gardé pour la prochaine visite : le tirage suivant, une fois celui-ci vu et le suivant chargé. Chaque visite garde donc ses nouvelles cartes.
  function garde(cp) { const e = arPret && cp.querySelector('.acr[data-acp="ar"] .ar-cs'); if (e) e.innerHTML = arPret.map(x => arCarte(x.c)).join(''); }
  function ar() {
    const l = arLot(); if (!l) return '';
    return `<section class="acr" data-acp="ar"><div class="acp-h2"><b class="acp-t">${tr('IR et SIR à saisir')}</b><span class="acp-s">${esc(F('Toutes à moins de {0}', money(5 * echDevise(), null, 0)))}</span></div>
      <div class="ar-cs">${l.map(arCarte).join('')}</div>
      <div class="acp-a"><button type="button" class="acp-go" data-acpa="autres">${FLECHES}${tr('D’autres cartes')}</button><a class="acp-tv" href="#/recherche?preset=petitprix">${tr('Tout voir')}</a></div></section>`;
  }
  // Les cartes montrent leur dos tout de suite, puis chacune se retourne dès que son image est là : jamais de carte vide
  let arTourne = false;
  const image = src => new Promise(ok => { if (!src) { ok(); return; } const i = new Image(); i.onload = i.onerror = () => (i.decode ? i.decode().then(ok, ok) : ok()); i.src = src; setTimeout(ok, 2500); });
  const srcDe = html => { const m = /src="([^"]+)"/.exec(html); return m ? m[1].replace(/&amp;/g, '&') : ''; };
  let arPret = null; // le tirage suivant, déjà chargé
  const arPrepare = () => { if (!arPret) { const l = arSuite(); arPret = l.map(c => { const h = carte(c); return { c, h, p: image(srcDe(h)) }; }); Promise.all(arPret.map(x => x.p)).then(() => { if (app.dataset.r === '') keepHome(); }); } return arPret; };
  function autres(bt) {
    const sec = bt.closest('.acr'); if (!sec || arTourne || !AR) return;
    const lot = arPrepare(); arPret = null; AR.vues = lot.map(x => x.c); arTourne = true;
    const ic = bt.querySelector('svg'); if (ic && !calme()) ic.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }], { duration: 600, easing: 'cubic-bezier(.4,0,.2,1)' });
    Promise.all([...sec.querySelectorAll('.ar-k')].map(async (k, i) => {
      const x = lot[i], ro = k.querySelector('.ar-ro'), fa = k.querySelector('.ar-fa'), lg = k.querySelector('.ar-lg');
      const pose = () => { fa.innerHTML = x.h; k.href = lienCarte(x.c); lg.insertAdjacentHTML('beforeend', `<span class="ar-l">${arTexte(x.c)}</span>`); const [v, l] = lg.children; return [v, l]; };
      if (calme() || !k.offsetWidth) { await x.p; pose()[0].remove(); return; }
      const o = { duration: 460, delay: i * 90, fill: 'both', easing: 'cubic-bezier(.45,0,.55,1)' };
      const a = ro.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }], o);
      await a.finished.catch(() => {}); await x.p;
      // Le nom et le prix défilent pendant que la nouvelle carte se montre : l'ancien monte, le nouveau arrive d'en dessous, jamais de vide
      const [vieux, neuf] = pose(), l = { duration: 460, fill: 'both', easing: 'cubic-bezier(.3,0,.2,1)' };
      vieux.animate([{ transform: 'none' }, { transform: 'translateY(-105%)' }], l); neuf.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }], l);
      const b = ro.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(360deg)' }], { ...o, delay: 0, easing: 'cubic-bezier(.3,0,.2,1)' });
      await b.finished.catch(() => {}); a.cancel(); b.cancel(); vieux.remove(); neuf.getAnimations().forEach(y => y.cancel());
    })).then(() => { arTourne = false; setTimeout(arPrepare, 200); });
  }

  /* ---------- 4. La question du jour : la première du « Défi du jour » (quiz.js). Répondue, elle quitte l'accueil jusqu'au lendemain. ---------- */
  const SEUIL = 20; // réponses à partir desquelles le taux de réussite veut dire quelque chose
  const tauxTxt = v => { const n = v.a + v.b; if (n < SEUIL) return ''; const p = Math.round(100 * v.a / n); return F(p < 50 ? 'Seulement {0} % de bonnes réponses' : '{0} % de bonnes réponses', p); };
  function quiz() {
    const Q = window.CallItQuiz; if (!Q || !Q.question || Q.fait()) return '';
    const q = Q.question(); if (!q) return '';
    const cle = cleQuiz();
    setTimeout(() => lireCompte(cle, v => { const t = tauxTxt(v), e = document.querySelector('.acq-q .acp-s'); if (t && e) e.textContent = t; }), 0);
    const v0 = comptes.get(cle), k = (c, i) => `<button type="button" class="${i ? 'd' : 'g'}" data-acpa="quiz" aria-label="${esc(cardName(c))}"><span><i style="${tuileStyle(c)}"><em><u>${imgNue(c, undefined, 'high', 'en')}<img class="dos" src="${surSite('img/dos-callit.webp')}" alt=""></u></em></i></span></button>`;
    // Les deux dessins face à face, deux cartes qui se retournent ensemble (02/01/2027) : toucher un dessin ouvre le défi, toucher un nom répond
    return `<section class="acq acq-q" data-acp="quiz"><div class="acp-h2"><b class="acp-t">${tr('Laquelle vaut le plus ?')}</b><span class="acp-s">${esc((v0 && tauxTxt(v0)) || F('Défi du jour'))}</span></div>
      <div class="acq-vs">${q.map(k).join('')}</div>
      <div class="acj-rs">${q.map(c => `<button type="button" data-acpa="quiz" data-k="${esc(c.key)}">${esc(cardName(c))}</button>`).join('')}</div>
      <div class="acq-pg" role="img" aria-label="${tr('Défi du jour : 10 questions')}">${'<u></u>'.repeat(10)}</div></section>`;
  }

  /* ---------- 5. Le bloc du jour : une sortie quand elle est proche, sinon quelque chose de nouveau chaque jour ---------- */
  const fichiers = new Map(); // url → promesse
  const lire = u => { if (!fichiers.has(u)) fichiers.set(u, fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null)); return fichiers.get(u); };
  const bloc = (type, titre, sous, corps, bas) => `<section class="acq acq-j j-${type}" data-acp="${type}"><div class="acp-h2"><b class="acp-t">${esc(titre).replace(/ ([?:!])/g, '\u00a0$1')}</b><span class="acp-s">${esc(sous)}</span></div>${corps}${bas ? `<div class="acp-a">${bas}</div>` : ''}</section>`;
  const belle = c => !c.x && c.set.reg === 'en' && hasImg(c) && !isHidden(c) && price(c) > 0;
  // Certaines images annoncées n'existent pas à la source (Galerie de Dresseurs, 26/12) : seules les cartes qu'on voit vraiment sont montrées
  const visible = c => new Promise(ok => { const u = srcDe(carte(c)); if (!u) { ok(false); return; } const i = new Image(); i.onload = () => ok(i.naturalWidth > 40); i.onerror = () => ok(false); i.src = u; setTimeout(ok, 8000, false); });
  const montrables = async (l, n) => { const v = await Promise.all(l.slice(0, n).map(visible)), b = l.filter((_, i) => v[i]); return b.length >= n || l.length <= n ? b.slice(0, n) : montrables(b.concat(l.slice(n)), n); };
  /* « Tu connais bien … ? » : trois niveaux (les trois traits), puis un autre Pokémon, illustrateur ou set (02/01/2027, quiz.js).
     La première question est posée là, sur une belle illustration : toucher une réponse ouvre la partie, déjà commencée. */
  const SUJETS = { dex: [() => SCAN_STARS, 'qp', d => speciesName(d)], ill: [() => topArtists().map(x => x.i), 'qi', i => DB.ills[i]], set: [() => CallItQuiz.series().map(si => DB.sets[si].id), 'qs', id => setName(DB.sets.find(s => s.id === id))] };
  function sujetDuJour(type) { const [ids, graine, nom] = SUJETS[type], l = ids(); if (!l.length) return null; const id = CallItQuiz.sujetDe(type, l, x => tire(x, graine)); return { id, nom: nom(id) }; }
  // Sujet terminé : un illustrateur après un Pokémon, puis un set, puis un autre Pokémon (02/01/2027 : « des illustrateurs aussi et des sets »)
  const APRES = ['dex', 'ill', 'set'], BLOC_DE = { dex: 'quizpokemon', ill: 'quizillustrateur', set: 'quizserie' };
  function suivant(type) {
    for (let i = 1; i <= 3; i++) { const t = APRES[(APRES.indexOf(type) + i) % 3], s = (PKM || t !== 'dex') && sujetDuJour(t); if (s) return { type: t, ...s }; }
    return null;
  }
  async function quizSujet(type, nomBloc) {
    const s = window.CallItQuiz && sujetDuJour(type); if (!s) return '';
    const n = CallItQuiz.niveau(type, s.id), vue = async k => { const q = CallItQuiz.premiere(type, s.id, k > 0); return !q || await visible(q.c) ? q : k < 3 ? vue(k + 1) : null; }, q = await vue(0); if (!q) return '';
    const joue = `data-acpa="sujet" data-sujet="${type}" data-id="${esc(String(s.id))}" data-j="${esc(q.jeton)}"`;
    return bloc(nomBloc, F('Tu connais bien {0} ?', s.nom), q.txt, `<button type="button" class="acj-il" ${joue} style="${tuileStyle(q.c)}" aria-label="${esc(cardName(q.c))}">${imgNue(q.c, undefined, 'high', 'en')}</button>
      <div class="acj-rs">${q.reps.map((r, i) => `<button type="button" ${joue} data-r="${i}">${esc(r)}</button>`).join('')}</div>
      <div class="acq-pg n3" role="img" aria-label="${esc(F('Niveau {0} sur 3', n))}">${[1, 2, 3].map(x => `<u${x <= n ? ' class="on"' : ''}></u>`).join('')}</div>`);
  }
  const TYPES = {
    // Une sortie proche : 3 semaines avant, 2 semaines après
    async sortie(force) {
      const [S0, I] = await Promise.all([lire('data/sorties.json'), lire('data/sorties-images.json')]); if (!S0 || !I) return '';
      const j = Date.parse(new Date().toISOString().slice(0, 10)), s = (S0.sorties || []).filter(x => (x.jeu || 'pkm') === GAME && x.zone === 'int' && x.d.length === 10 && I[x.id] && I[x.id].hero && (force || (j >= Date.parse(x.d) - 21 * 864e5 && j <= Date.parse(x.d) + 14 * 864e5))).sort((a, b) => a.d.localeCompare(b.d))[0];
      if (!s) return '';
      const nom = ((s.n && (s.n[UI] || s.n.en)) || '').replace(/^.*(?:\s-\s|\s?[–—]\s?)/, ''), quand = new Date(s.d + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
      const im = u => `<img src="${esc(surSite(u))}" alt="" decoding="async">`;
      return bloc('sortie', nom, F(Date.parse(s.d) > j ? 'Sortie le {0}' : 'Sorti le {0}', quand), `<div class="acj-so${(s.cartes || []).length === 3 ? '' : ' seule'}" aria-hidden="true">${(s.cartes || []).length === 3 ? s.cartes.map(im).join('') : ''}<img class="et" src="${esc(surSite(I[s.id].hero))}" alt=""></div>`,
        `<a class="acp-go" href="#/sorties">${tr('Voir la sortie')}</a><a class="acp-tv" href="#/voyage"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>${tr('Près de chez toi')}</a>`);
    },
    // Un Pokémon glissé dans l'illustration d'une autre carte (places vérifiées à la main : data/cameos-pos.json)
    async cache() {
      if (!PKM) return ''; const P = await lire('data/cameos-pos.json'); if (!P || !P.p) return '';
      const l = []; for (const [k, ds] of Object.entries(P.p)) { const c = BYKEY.get(k); if (!c || !FULLART.has(rar(c)) || !belle({ ...c, set: c.set, p: c.p }) && !hasImg(c)) continue;
        for (const [d, [x, y, w, h]] of Object.entries(ds)) if (+d !== c.dex && w * h < 260 && x > 6 && x + w < 94 && y > 15 && y + h < 58) l.push([c, d, [x, y, w, h]]); }
      const t = tire(l, 'cache'), nom = t && (speciesName(+t[1]) || '').replace(/[- ](ex|gx|v|vmax|vstar)$/i, ''); if (!nom) return '';
      const [c, , [x, y, w, h]] = t;
      return bloc('cache', F('Où est {0} ?', nom), tr('Il s’est glissé dans l’illustration'), `<div class="acj-ca"><div class="acj-g" data-key="${esc(c.key)}" data-nm="${esc(cardName(c))}" data-set="${esc(setName(c.set))}">${carte(c)}<i class="acj-o" style="left:${x + w / 2}%;top:${y + h / 2}%;width:${Math.max(16, w * 1.35)}%"></i></div></div>`,
        `<button type="button" class="acp-go" data-acpa="grand">${tr('Agrandir la carte')}</button><button type="button" class="acp-tv" data-acpa="trouve">${tr('Voir la réponse')}</button>`);
    },
    // Laquelle préfères-tu ? Le même duo pour tout le monde
    async vote() {
      const l = CARDS.filter(c => (PKM ? rar(c) === 'Illustration rare' : price(c) >= 20) && belle(c)); if (l.length < 40) return '';
      const a = tire(l, 'vote1'), b = tire(l.filter(c => c.s === a.s && c.key !== a.key && (!PKM || c.dex !== a.dex)), 'vote2') || tire(l.filter(c => c !== a), 'vote3');
      if (!a || !b || !(await visible(a)) || !(await visible(b))) return '';
      cleVote = cle('v', [a, b]);
      const fait = load('accVote', {}), mien = fait.c === cleVote ? fait.v : '';
      return bloc('vote', tr('Laquelle préfères-tu ?'), mien ? tr('Merci pour ton vote !') : tr('Touche une carte pour voter'), `<div class="acj-vo">${[a, b].map((c, i) => `<button type="button" data-acpa="vote" data-v="${'ab'[i]}"${mien ? ' disabled' : ''} class="${mien === 'ab'[i] ? 'mien' : ''}" aria-label="${esc(cardName(c))}">${carte(c)}<b class="acj-pc" hidden></b></button>`).join('')}</div>`, '');
    },
    // Une salle 3D que son propriétaire a publiée
    async salle() {
      if (!(window.CallItSalle && CallItSalle.dispo()) || typeof SUPA === 'undefined') return '';
      const g = q => fetch(SUPA.url + '/rest/v1/' + q, { headers: { apikey: SUPA.key } }).then(r => (r.ok ? r.json() : [])).catch(() => []);
      const l = await g('sl_salles?select=user_id,vignette&vignette=not.is.null&limit=200'), s = Array.isArray(l) && tire(l.filter(x => /^[0-9a-f-]{36}$/.test(x.user_id) && window.CallItSalles && CallItSalles.PHOTO_URL(x.vignette)), 'salle'); if (!s) return '';
      const p = (await g('sl_profils?select=pseudo&user_id=eq.' + s.user_id))[0]; if (!p || !p.pseudo) return '';
      return bloc('salle', tr('Visite une salle 3D'), F('Celle de {0}', p.pseudo), `<div class="acj-ca"><img class="acj-sa" src="${esc(CallItSalles.PHOTO_URL(s.vignette))}" alt=""></div>`, `<a class="acp-go" href="#/salle/v/${s.user_id}">${tr('Visiter')}</a>`);
    },
    quizpokemon: async () => (PKM ? quizSujet('dex', 'quizpokemon') : ''), // async comme les autres : choisirJour() attend une promesse
    quizillustrateur: () => quizSujet('ill', 'quizillustrateur'),
    quizserie: () => quizSujet('set', 'quizserie')
  };
  /* ---------- 6. L'artiste de la semaine, plus bas dans l'accueil (viewGalerieHome) ---------- */
  let ART = null; // { sig, l } : ses cartes dont l'image existe
  function artiste(a) {
    const sig = GAME + '|' + a.i + '|' + CARDS.length, choix = () => { const n = CARDS.filter(c => c.i === a.i && c.set.reg === 'en' && (c.dex || !PKM) && hasImg(c) && !isHidden(c)).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 12); return n; };
    if (!ART || ART.sig !== sig) {
      const moi = ART = { sig, l: choix() };
      montrables(moi.l, 5).then(l => { if (ART !== moi) return; const avant = moi.l.slice(0, 5).map(c => c.key).join(); moi.l = l; const e = document.querySelector('.acr-w'); if (e && l.map(c => c.key).join() !== avant) { e.outerHTML = artiste(a); suivre(); } });
    }
    if (ART.l.length < 3) return '';
    return `<section class="acr acr-w" data-acp="artiste"><div class="acp-h2"><b class="acp-t">${tr('L\'artiste de la semaine')}</b><span class="acp-s"><b>${esc(a.name)}</b><br>${esc(F('{0} cartes dessinées', a.n.toLocaleString(LOCALE)))}</span></div>
      <div class="ar-cs">${ART.l.slice(0, 5).map(c => `<a class="ar-k" href="${lienCarte(c)}"><span class="ar-ro"><span class="ar-fa">${carte(c)}</span></span><span class="ar-lg"><em>${esc(cardName(c))}</em><b>${price(c) ? eurC(price(c)) : ''}</b></span></a>`).join('')}</div>
      <div class="acp-a"><a class="acp-go" href="${artistHref(a.name)}">${tr('Voir ses cartes')}</a></div></section>`;
  }
  // Les quiz et les votes d'abord, un type différent chaque jour ; si un type n'a rien à montrer, le suivant prend sa place
  const TOUR = ['quizpokemon', 'cache', 'vote', 'quizillustrateur', 'quizserie', 'salle'];
  let J = null; // { sig, html, vieux }
  // Retour sur l'accueil : le bloc gardé reste affiché le temps de préparer celui du jour, au lieu d'un bloc vide (30/12/2026)
  const jourGarde = () => { const e = document.querySelector('#app .acq-j'); if (!e) return ''; const c = e.cloneNode(true); c.classList.add('acq-att'); c.inert = true; return c.outerHTML; };
  const jourSig = () => [GAME, jourN(), UI, S.nameLang, userCur(), window.CallItQuiz ? CallItQuiz.etat() : ''].join('|');
  async function choisirJour() {
    const [j, jeu, type] = load('quizSuite', []);
    if (j === jourUTC() && jeu === GAME && BLOC_DE[type]) { const h = await TYPES[BLOC_DE[type]](); if (h) return h; }
    const force = /[?&]bloc=([a-z]+)/.exec(location.search); if (force && TYPES[force[1]]) return TYPES[force[1]](true); // essai : ?bloc=vote
    for (const t of ['sortie', ...TOUR.map((_, i) => TOUR[(jourN() + i) % TOUR.length])]) { const h = await TYPES[t]().catch(e => { console.error(e); return ''; }); if (h) return h; }
    return '';
  }
  function jour() {
    const sig = jourSig();
    if (!J || J.sig !== sig) { const moi = J = { sig, html: null, vieux: J ? '' : jourGarde() }; setTimeout(() => choisirJour().catch(e => { console.error(e); return ''; }).then(h => { if (J !== moi) return; moi.html = h; const e = document.querySelector('.acq-att'); if (e) { if (h) { e.outerHTML = vagTenir(h); suivre(); majVote(); } else e.remove(); } }), 0); }
    setTimeout(majVote, 0);
    return J.html == null ? J.vieux || '<div class="sk acq acq-att" aria-hidden="true"></div>' : J.html;
  }
  // Un niveau vient d'être réussi : le bloc suivant se prépare tout de suite, l'ancien reste affiché en attendant
  function refaire() { if (!J || J.sig === jourSig()) return; const v = jourGarde(), h = jour(), e = document.querySelector('.acq-j'); J.vieux = v; if (e && J.html == null) e.outerHTML = v || h; }
  const majVote = () => { const f = load('accVote', {}); if (f.c && f.c === cleVote && document.querySelector('.j-vote')) lireCompte(cleVote, v => montrerVote(v, f.v)); };
  function montrerVote(v, mien) {
    const el = document.querySelector('.j-vote'); if (!el) return; const n = v.a + v.b; if (!n) return;
    const pa = Math.round(100 * v.a / n), bt = [...el.querySelectorAll('.acj-vo button')];
    bt.forEach((b, i) => { b.disabled = true; b.classList.toggle('mien', mien === 'ab'[i]); const p = b.querySelector('.acj-pc'); p.hidden = false; p.textContent = (i ? 100 - pa : pa) + ' %'; });
    el.querySelector('.acp-s').textContent = n === 1 ? tr('Merci, premier vote du jour !') : F('Merci ! {0} votes aujourd’hui', n.toLocaleString(LOCALE));
  }

  /* ---------- L'ensemble ---------- */
  const ATT_BAS = () => `${PKM ? `<section class="sk acr"><div class="acp-h2"><b class="acp-t">${tr('IR et SIR à saisir')}</b></div></section>` : ''}<div class="acq-g">${GRIS('acq', 2)}</div>`;
  // Avant les cartes : ce qui n'en a pas besoin est déjà là, à sa place (30/12/2026 : « on commence déjà par le haut ? »)
  function haut() {
    if (!CARDS.length) return `<div class="acp">${scan(true)}${GRIS('acp-e')}<div class="acp-h">${top5Forme()}</div>${ATT_BAS()}</div>`;
    return `<div class="acp">${scan()}${enchere()}<div class="acp-h">${top5Place()}</div>${ar()}<div class="acq-g">${quiz()}${jour()}</div></div>`;
  }

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.tst-acc')) etape('accueil/clic-testeur'); // le bandeau des testeurs (app/testeur.js)
    const s = e.target.closest && e.target.closest('.acp [data-acp], .acp .t5'); if (!s) return;
    const b = e.target.closest('a, button'); if (b) etape('accueil/clic-' + (s.dataset.acp || 'hausse'));
    const a = b && b.dataset.acpa; if (!a) return; e.preventDefault();
    if (a === 'autres') autres(b);
    else if (a === 'quiz') { if (window.CallItQuiz) CallItQuiz.ouvrir(b.dataset.k); }
    else if (a === 'sujet') { if (window.CallItQuiz) CallItQuiz.sujet(b.dataset.sujet, b.dataset.id, b.dataset.j, b.dataset.r == null ? -1 : +b.dataset.r); }
    else if (a === 'grand') { const g = s.querySelector('.acj-g'); if (g && window.CallItAgrandir) CallItAgrandir(g); }
    else if (a === 'trouve') { s.classList.toggle('vu'); b.textContent = tr(s.classList.contains('vu') ? 'Cacher la réponse' : 'Voir la réponse'); }
    else if (a === 'vote') {
      const v = b.dataset.v, c = cleVote; s.querySelectorAll('.acj-vo button').forEach(x => { x.disabled = true; }); b.classList.add('mien'); s.querySelector('.acp-s').textContent = tr('Merci pour ton vote !');
      save('accVote', { c, v }); J = null; // au prochain dessin, le bloc est refait avec le résultat
      compter(c, v).then(x => { if (x) montrerVote(x, v); });
    }
  });

  /* ---------- Ce qui suit l'affichage : l'animation du scan, les images qui bougent seulement à l'écran, les blocs vus ---------- */
  const comptesVus = new Set();
  // Le duel du jour : deux cartes face cachée se retournent ensemble, puis grandissent jusqu'au dessin. Une fois par duel, quand les images sont là (1,2 s au plus)
  // La clé se lit sur le bloc : l'accueil gardé de la dernière visite s'affiche avant que les cartes soient chargées
  let duelVu = '', duelA = 0; const cleDuel = v => [...v.parentNode.querySelectorAll('[data-k]')].map(b => b.dataset.k).join();
  function duelPret(v) {
    if (v._an) return; v._an = [];
    const reprise = duelVu === cleDuel(v) ? performance.now() - duelA : -1; // l'accueil se redessine en plein mouvement : il continue où il en était
    if (!regard || reprise > 1700 || matchMedia('(prefers-reduced-motion: reduce)').matches || !v.animate) return;
    v.querySelectorAll('button').forEach((b, i) => {
      const m = b.getBoundingClientRect(), e = b.querySelector('em'), r = e.getBoundingClientRect(); if (!r.height || !m.height) return;
      const s = (m.height - 16) / r.height, sens = i ? 1 : -1, x = m.left + m.width / 2 + sens * 8 - r.left - r.width / 2, y = m.top + m.height / 2 - r.top - r.height / 2;
      const pose = (k, a) => `translate(${x}px, ${y}px) rotate(${a * sens}deg) scale(${s * k})`;
      const t = { duration: 1500, delay: 200, fill: 'backwards' };
      v._an.push(e.animate([{ transform: pose(1, 4), easing: 'ease-in-out' }, { transform: pose(1.04, 0), offset: .42, easing: 'cubic-bezier(.5, 0, .1, 1)' }, { transform: 'translate(0, 0) rotate(0deg) scale(1)' }], t),
        e.firstChild.animate([{ transform: `perspective(1400px) rotateY(${180 * sens}deg)` }, { transform: 'perspective(1400px) rotateY(0deg)' }], { ...t, duration: 800, easing: 'cubic-bezier(.45, 0, .2, 1)' }));
    });
    v._an.forEach(a => { if (reprise < 0) a.pause(); else a.currentTime = reprise; }); if (reprise >= 0) v._la = 1;
  }
  function duelEntre(v) {
    if (!v || v._la || !v._an || !v._an.length) return; v._la = 1;
    Promise.race([Promise.all([...v.querySelectorAll('img')].map(i => i.decode().catch(() => 0))), new Promise(r => setTimeout(r, 1200))]).then(() => { if (v.isConnected) { duelVu = cleDuel(v); duelA = performance.now(); v._an.forEach(a => a.play()); } });
  }
  const regard = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    e.target.classList.toggle('acp-la', e.isIntersecting); // les mouvements en CSS ne tournent qu'avec cette classe
    // Calés sur l'horloge de la page : si l'accueil se redessine (des prix arrivent), le duel et « Jouer » continuent où ils en étaient
    if (e.isIntersecting && e.target.getAnimations) for (const an of e.target.getAnimations({ subtree: true })) if (/^ac[qj]/.test(an.animationName || '')) an.startTime = 0;
    if (e.intersectionRatio < .5 || !DB) return;
    duelEntre(e.target.querySelector('.acq-vs'));
    const t = e.target.dataset.acp || 'hausse', k = jourN() + t; if (comptesVus.has(k)) return; comptesVus.add(k); etape('accueil/vu-' + t);
    if (t === 'ar') { const pret = () => (VAG ? setTimeout(pret, 400) : arPrepare()); setTimeout(pret, 600); } // le prochain tirage est prêt quand on touche le bouton
  }), { threshold: [0, .5] }) : null;
  function suivre() {
    const g = document.querySelector('.acp'); if (!g) { repere = null; return; } // autre écran : au retour, le scan repart du début
    g.querySelectorAll('.scd-cw').forEach(animerScan);
    const v = g.querySelector('.acq-vs'); if (v) duelPret(v);
    if (regard) g.querySelectorAll('[data-acp], .t5:not(.t5-place)').forEach(x => { if (!x._vu) { x._vu = 1; regard.observe(x); } });
  }
  new MutationObserver(suivre).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

  window.CallItPortes = { haut, garde, artiste, cadre: cadreDe, compter: (v) => compter(cleQuiz(), v), refaire, suivant };
})();
