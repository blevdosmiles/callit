/* CallIt! · Les jeux de cartes : la liste, le jeu choisi, et le passage d'un jeu à l'autre sans recharger la page. */
'use strict';

/* ---------- Jeux de cartes ---------- */
// Pokémon : data/cards.json (TCGdex). Autres jeux : data/jeux/<code>.json (même format), préparés chaque semaine
// par .github/workflows/jeux.yml. cm = chemin du jeu sur Cardmarket.
const GAMES = {
  pkm: { name: 'Pokémon', file: 'data/cards.json', cm: 'Pokemon', ebay: 'pokemon', size: '63 × 88 mm' },
  mtg: { name: 'Magic', long: 'Magic: The Gathering', file: 'data/jeux/mtg.json', cm: 'Magic', ebay: 'mtg', size: '63 × 88 mm' },
  ygo: { name: 'Yu-Gi-Oh!', file: 'data/jeux/ygo.json', cm: 'YuGiOh', ebay: 'yugioh', size: '59 × 86 mm' },
  op: { name: 'One Piece', long: 'One Piece Card Game', file: 'data/jeux/op.json', cm: 'OnePiece', ebay: 'one piece', size: '63 × 88 mm' },
  lor: { name: 'Lorcana', long: 'Disney Lorcana', file: 'data/jeux/lor.json', cm: 'Lorcana', ebay: 'lorcana', size: '63 × 88 mm' },
  fab: { name: 'Flesh and Blood', file: 'data/jeux/fab.json', cm: 'FleshAndBlood', ebay: 'flesh and blood', size: '63 × 88 mm' },
  rb: { name: 'Riftbound', long: 'Riftbound (League of Legends)', file: 'data/jeux/rb.json', cm: 'Riftbound', ebay: 'riftbound', size: '63 × 88 mm' },
  gun: { name: 'Gundam', long: 'Gundam Card Game', file: 'data/jeux/gun.json', cm: 'Gundam', ebay: 'gundam card game', size: '63 × 88 mm' },
  dg: { name: 'Digimon', long: 'Digimon Card Game', file: 'data/jeux/dg.json', cm: 'Digimon', ebay: 'digimon card', size: '63 × 88 mm' },
  // Sport : pas de base de cartes, chacun ajoute les siennes (sport.js)
  sport: { name: 'Sport', long: 'Cartes de sport', file: 'data/jeux/sport.json', cm: '', ebay: 'card', size: '63,5 × 88,9 mm' }
};
if (!GAMES[S.game]) S.game = 'pkm';
// Le jeu d'une carte, d'après sa clé (« op:OP-10:… » ; « en:… », « ja:… », « cm:… » pour Pokémon)
const jeuDeCle = k => { const m = /^(en|ja|cm|mtg|ygo|op|lor|fab|rb|gun|dg):/.exec(k || ''); return !m ? '' : GAMES[m[1]] ? m[1] : 'pkm'; };
// Carte ouverte par un lien (fiche ou « Je cherche cette carte ») : l'appli s'ouvre dans le jeu de cette carte, même règle que
// demarrage.js. Avant (24/12/2026), une carte One Piece partagée donnait « Carte introuvable » chez qui a l'appli réglée sur Pokémon.
const jeuDuLien = () => { const m = /^#\/?(?:carte|cherche)\/([^?\/]+)/.exec(location.hash); try { return m ? jeuDeCle(decodeURIComponent(m[1])) : ''; } catch (e) { return ''; } };
// Jeu affiché : il peut changer sans recharger la page (switchGame), d'où « let »
if (!S.face) S.game = jeuDuLien() || S.game; // toute première visite, venue par une carte One Piece : c'est son jeu de départ
let GAME = jeuDuLien() || S.game, PKM = GAME === 'pkm', GI = GAMES[GAME];
const noteJeu = () => { document.documentElement.dataset.jeu = GAME; }; noteJeu(); // pour le style : ce qui n'existe que pour un jeu
// Clé d'une carte d'un autre jeu que celui chargé (« mtg:… », « en:… » pour Pokémon) : on la garde telle quelle
const otherGameKey = k => !!k && (PKM ? /^(mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.test(k) : /^(en|ja|mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.test(k) && !k.startsWith(GAME + ':'));
let SPORT_ON = GAME === 'sport'; // cartes de sport : clés « sport:<id> », ajoutées par l'utilisateur (sport.js)
const knownKey = k => BYKEY.has(k) || otherGameKey(k) || (SPORT_ON && /^sport:/.test(k || ''));
const SRC = () => (DB && DB.priceSource) || 'Cardmarket';
// Source du prix d'une carte : celle du jeu, sauf les impressions Yu-Gi-Oh! pas encore reliées à Cardmarket (« pu » : prix TCGplayer)
const SRCc = c => (c && c.pu ? 'TCGplayer' : SRC());
// Le haut de la Recherche : le jeu à droite du titre, dans un bouton qui s'agrandit en liste (Jérémie, 25/12/2026 : « beaucoup de boutons »)
const boutonMenu = (act, nom, sur, titre, dr) => `<button type="button" class="btn small ce-menu${sur ? ' mis' : ''}" data-act="${act}" aria-haspopup="dialog" aria-label="${esc(titre + ' : ' + nom)}">${dr == null ? '' : `<i class="ce-dr">${dr}</i>`}<span>${esc(nom)}</span>${chevBas}</button>`;
const hautRecherche = () => `<div class="top srch-top"><h1 class="title">Recherche</h1>${boutonMenu('jeumenu', GAMES[switching || GAME].name, false, tr('Jeu de cartes'))}</div>`;
function gameChips() {
  const cur = switching || GAME; // pendant un changement de jeu, le jeu touché reste allumé
  return `<div class="chips scroll gamechips" role="group" aria-label="Jeu de cartes">${shownGames().map(([k, g]) => `<button class="chip${k === cur ? ' on' : ''}" data-act="gamechip" data-v="${k}" aria-pressed="${k === cur}">${esc(g.name)}</button>`).join('')}</div>`;
}
// Le jeu d'une ligne de la collection, des envies ou des ventes, d'après sa clé (les produits scellés sont tous Pokémon)
const gameOf = k => { const m = /^(mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.exec(k || ''); return m ? m[1] : 'pkm'; };
// Les jeux proposés en haut de Mes cartes, Mes envies, Mes classeurs, Mes decks et Vendre : ceux de l'écran, celui qui est ouvert et ceux
// de la collection (le sport n'a que Mes cartes). Les mêmes d'un onglet à l'autre (25/12/2026). l : [jeu, nombre] de chaque ligne de l'écran.
const colJeuxVus = l => {
  const cur = switching || GAME, n = new Map(), miens = new Set(collection.map(it => gameOf(it.key)));
  for (const [g, q] of l) if (q > 0) n.set(g, (n.get(g) || 0) + q);
  for (const x of wish.items) miens.add(gameOf(x.key));
  for (const d of myDecks) miens.add(d.game || 'pkm');
  for (const [g, q] of (window.CallItClasseurs && CallItClasseurs.nombres ? CallItClasseurs.nombres() : [])) if (q > 0) miens.add(g);
  return Object.keys(GAMES).filter(g => n.has(g) || g === cur || (miens.has(g) && g !== 'sport')).map(g => [g, n.get(g) || 0]);
};
const chevBas = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
// Une seule ligne sous les onglets, la même sur les quatre : le jeu ouvert, puis ce que l'onglet y ajoute. Les choix sont dans une feuille
// (25/12/2026 : trois rangées de boutons l'une sous l'autre avant la première envie). Rien pour le jeu quand on n'en a qu'un.
let colChoix = [];
function colLigne(l, suite = '') {
  colChoix = colJeuxVus(l);
  const jeu = colChoix.length > 1 ? `<button type="button" class="btn small ce-menu" data-act="colgame" aria-haspopup="dialog"><span>${esc(GAMES[switching || GAME].name)}</span>${chevBas}</button>` : '';
  if (window.CallItOnglets) CallItOnglets.ligne();
  return jeu || suite ? `<div class="pad ce-ligne">${jeu}${suite}</div>` : '';
}
// Vendre (29/12/2026, Jérémie : « on les met pas en haut, à côté de Vendre, avec un petit bouton qui défile ? ») : le jeu ouvert est à droite du
// titre, dans le même bouton que sur Recherche. Les jeux proposés sont ceux de l'ancienne rangée : ceux où il y a de quoi vendre, et ceux de ses cartes.
function jeuTitre(l) {
  const n = new Map(), cur = switching || GAME, miens = new Set(collection.map(it => gameOf(it.key)));
  for (const [g, q] of l) n.set(g, (n.get(g) || 0) + q);
  colChoix = Object.keys(GAMES).filter(g => n.get(g) > 0 || g === cur || (miens.has(g) && g !== 'sport')).map(g => [g, n.get(g) || 0]);
  return colChoix.length > 1 ? boutonMenu('colgame', GAMES[cur].name, false, tr('Jeu de cartes')) : '';
}
// Le bouton s'agrandit et devient la liste de ses choix, puis se referme sur le nom choisi, qui le rejoint (Jérémie, 25/12/2026 : « des éléments
// qui se déplacent d'un endroit à l'autre, s'agrandissent, pour donner une continuité »). opts = [valeur, nom, nombre, drapeaux] ; nb : le nombre est dans le bouton
function menuBouton(btn0, titre, opts, cur, choisir, pied = '') {
  const ok = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  let btn = btn0;
  const d = document.createElement('dialog'), b0 = btn.getBoundingClientRect(), W = document.documentElement.clientWidth, w = Math.min(W - 32, pied ? 300 : opts.some(o => o[3]) ? 288 : 232), x = Math.max(16, Math.min(b0.left, W - 16 - w));
  d.className = 'ce-pop'; d.setAttribute('aria-label', titre);
  d.innerHTML = `<div class="ce-pop-o"><div class="ce-pop-c"><div class="ce-pop-t"></div><div class="ce-pop-l" role="listbox" aria-label="${esc(titre)}">${opts.map(([v, nom, n, dr]) => `<button type="button" class="ch-opt" role="option" data-v="${esc(v)}" aria-selected="${v === cur}">${dr ? `<i class="ce-dr">${dr}</i>` : ''}<span>${esc(nom)}</span>${n == null ? '' : `<i class="num">${n.toLocaleString(LOCALE)}</i>`}${v === cur ? ok : '<i class="ch-vide"></i>'}</button>`).join('')}</div>${pied}</div></div>`;
  const o = d.firstElementChild, c = o.firstElementChild, tete = c.firstElementChild, liste = tete.nextElementSibling, calme = calmMotion();
  Object.assign(o.style, { left: x + 'px', top: b0.top + 'px', width: w + 'px' }); tete.style.paddingLeft = b0.left - x + 'px';
  const copie = btn.cloneNode(true); copie.removeAttribute('data-act'); copie.setAttribute('aria-label', F('Fermer')); tete.append(copie);
  document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true });
  const place = innerHeight - b0.top - 16; if (c.offsetHeight > place) liste.style.maxHeight = Math.max(144, liste.offsetHeight - (c.offsetHeight - place)) + 'px';
  const H = c.offsetHeight, ferme = r => `inset(0px ${w - (r.left - x) - r.width}px ${H - r.height}px ${r.left - x}px round 18px)`, ouvert = 'inset(0px 0px 0px 0px round 18px)', doux = 'cubic-bezier(.3,.9,.3,1)';
  const fleche = copie.querySelector(':scope > svg'); btn.style.visibility = 'hidden';
  if (!calme) { c.animate([{ clipPath: ferme(b0) }, { clipPath: ouvert }], { duration: 300, easing: doux }); fleche.animate([{ transform: 'none' }, { transform: 'rotate(180deg)' }], { duration: 300, easing: doux, fill: 'forwards' }); }
  let parti = false;
  const actuel = () => { if (!btn.isConnected) { btn = document.querySelector(`#app [data-act="${btn0.dataset.act}"]`) || btn; btn.style.visibility = 'hidden'; } return btn; }; // l'écran a pu être redessiné pendant que la liste était ouverte
  const part = (r, apres) => { // il se referme sur r, la place du bouton
    if (parti) return; parti = true; d.style.pointerEvents = 'none';
    const fin = () => { btn.style.visibility = ''; d.remove(); if (btn.isConnected) btn.focus({ preventScroll: true }); if (apres) apres(); };
    if (calme) return fin();
    fleche.animate([{ transform: 'rotate(180deg)' }, { transform: 'none' }], { duration: 260, easing: doux, fill: 'forwards' });
    const a = c.animate([{ clipPath: ouvert }, { clipPath: ferme(r) }], { duration: 280, easing: 'cubic-bezier(.4,0,.15,1)', fill: 'forwards' }); a.onfinish = a.oncancel = fin;
  };
  const choisi = el => { // le drapeau et le nom touchés montent dans le bouton, à la place des anciens
    const [, nom, n, dr] = opts.find(q => q[0] === el.dataset.v), PARTS = [':scope > .ce-dr', ':scope > span', ':scope > .num'], vu = e => e && e.getBoundingClientRect().width > 0;
    const pose = b => { const [i, t, k] = PARTS.map(q => b.querySelector(q)); if (i) i.innerHTML = dr || ''; t.textContent = nom; if (k) k.textContent = n.toLocaleString(LOCALE); };
    const l0 = actuel().getBoundingClientRect().width, avant = PARTS.map(q => copie.querySelector(q)).filter(vu).map(e => [e.cloneNode(true), e.getBoundingClientRect()]);
    pose(btn); const r = btn.getBoundingClientRect();
    if (!calme) {
      if (Math.abs(r.width - l0) > 1) btn.animate([{ width: l0 + 'px' }, { width: r.width + 'px' }], { duration: 280, easing: 'cubic-bezier(.4,0,.15,1)' }); // le bouton d'à côté suit
      const vole = (e, v, de, vers, o) => { e.classList.add('ce-pop-v'); Object.assign(e.style, { left: v.left - x + 'px', top: v.top - b0.top + 'px' }); c.append(e); e.animate([{ transform: de }, { transform: vers }], { fill: 'both', ...o }); };
      pose(copie);
      for (const q of PARTS) {
        const cible = copie.querySelector(q), de = el.querySelector(q); if (!vu(cible) || !vu(de)) continue;
        const p = de.getBoundingClientRect(), v = cible.getBoundingClientRect(), k = q.includes('dr') ? 1 : parseFloat(getComputedStyle(de).fontSize) / parseFloat(getComputedStyle(cible).fontSize), g = cible.cloneNode(true);
        g.style.transformOrigin = '0 50%'; de.style.visibility = 'hidden'; vole(g, v, `translate(${p.left - v.left}px, ${p.top + p.height / 2 - v.top - v.height / 2}px) scale(${k})`, 'none', { duration: 280, easing: 'cubic-bezier(.4,0,.15,1)' });
      }
      PARTS.forEach(q => { const e = copie.querySelector(q); if (e) e.style.opacity = 0; });
      for (const [e, v] of avant) vole(e, v, 'none', 'translateY(-32px)', { duration: 200, easing: 'ease-in' });
      c.classList.add('part');
    }
    part(r, () => choisir(el.dataset.v));
  };
  d.addEventListener('cancel', e => { e.preventDefault(); part(actuel().getBoundingClientRect()); });
  d.addEventListener('close', () => { btn.style.visibility = ''; d.remove(); }); // la page a changé
  d.addEventListener('click', e => {
    const el = e.target.closest('.ch-opt');
    if (el && el.dataset.v !== cur) choisi(el);
    else if (el || e.target === d || e.target.closest('.ce-pop-t, .ch-pied-act')) part(actuel().getBoundingClientRect()); // les actions du pied passent ensuite par data-act
  });
}
// Changer de jeu, sans recharger la page : le jeu touché s'allume et, s'il faut le télécharger, les cartes à l'écran se tournent tout de suite, face cachée ; elles
// montrent les nouvelles dès que le jeu est téléchargé et prêt (24/12/2026, choix de Jérémie, à la place d'un petit cercle qui tournait).
// Un jeu déjà ouvert pendant la visite revient immédiatement (ses cartes sont gardées en mémoire).
const surRecherche = () => /^#\/recherche(?=$|\?)/.test(location.hash);
let switching = '', jeuPrepare = ''; // jeuPrepare : jeu dont la Recherche se prépare ; l'ancienne reste affichée jusqu'au bout (render)
const allumeJeu = g => document.querySelectorAll('[data-act="gamechip"]').forEach(b => { const on = b.dataset.v === g; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
const markGame = g => { allumeJeu(g); if (window.CallItOnglets) CallItOnglets.nomme('#app [data-act="colgame"]', GAMES[g].name); };
async function switchGame(g, page) { // page : celle où l'on reste (rangée des jeux de Ma collection et de Vendre)
  if (g === GAME && !switching && S.game !== g) { S.game = g; saveS(); emprunt = null; } // jeu ouvert par un lien, choisi maintenant pour de bon
  if (!GAMES[g] || (g === GAME && !switching) || g === switching) return;
  switching = g;
  markGame(g);
  const rech = surRecherche(), O = window.CallItOnglets, tour = O && (page || rech || /^(#\/?)?$/.test(location.hash)) && !GAME_MEM.has(g) ? O.tourne() : 0; // déjà en mémoire : un seul tour, de l'ancienne carte à la nouvelle
  document.querySelectorAll('select[data-act="game"]').forEach(x => { x.value = g; });
  let b;
  try { b = await fetchGame(g); } catch (e) {
    if (switching !== g) return;
    switching = ''; markGame(GAME); document.querySelectorAll('select[data-act="game"]').forEach(x => { x.value = GAME; });
    toast(F('Impossible de charger les cartes. Vérifie ta connexion.')); const avant = O && O.photo(); render(true); if (O) O.retourne(avant); return;
  }
  if (switching !== g) return; // un autre jeu a été touché entre-temps
  S.game = g; saveS(); emprunt = null;
  setGame(b);
  if (surRecherche()) {
    jeuPrepare = g; const pret = await rechercheAvance(g); if (jeuPrepare === g) jeuPrepare = '';
    if (!pret) return;
  }
  await tour; if (switching !== g) return; // les cartes ont fini de se tourner
  if (rech && !surRecherche() && !page) page = location.hash || '#/'; // parti ailleurs entre-temps : on y reste
  switching = '';
  const avant = O && O.photo(), env = O && page && O.envies();
  // On reste sur la recherche (avec le même mot cherché) ou sur le quiz (24/12/2026 : choisir un autre jeu dans le quiz renvoyait à
  // l'accueil), sinon on revient à l'accueil ; les filtres de l'ancien jeu (set…) sont retirés
  const r = location.hash.split('?')[0], q = new URLSearchParams(location.hash.split('?')[1] || '').get('q');
  const to = page || (r === '#/recherche' ? '#/recherche' + (q ? '?q=' + encodeURIComponent(q) : '') : r === '#/quiz' ? '#/quiz' : '#/');
  if (rech && r === '#/recherche' && location.hash !== to) history.replaceState(null, '', to); // des Scellés, ou d'un set, aux cartes du jeu touché : même écran
  if (location.hash === to || (to === '#/' && (r === '' || r === '#' || r === '#/'))) {
    const puce = () => document.querySelector('#app [data-act="gamechip"][aria-pressed="true"], #app [data-act="colgame"]'), haut = puce() ? puce().getBoundingClientRect().top : -1, y0 = window.scrollY;
    render(); window.scrollTo(0, 0); if (O) { if (haut >= 0) O.tiens(puce(), haut, y0); O.reprise(); O.retourne(avant, true, O.bouge(env, true)); } // le jeu touché est à l'écran : la page reste où elle est
  } else location.hash = to;
  prepareHay(); fzWarm(); chargerImages(b);
  if (b.g === 'pkm') loadCmExtra(b); // cartes hors base, une fois par visite
}
// Changer de jeu dans la Recherche (24/12/2026, Jérémie : « des à-coups ») : ce que l'écran suivant va lire est calculé d'avance par
// tranches de 8 ms, l'ancien restant affiché. D'un bloc, l'écran restait figé plus d'une demi-seconde. Faux : un autre jeu a été touché.
async function rechercheAvance(g) {
  const la = () => switching === g, p = new URLSearchParams(location.hash.split('?')[1] || '');
  // Petits fichiers lus par l'écran suivant : attendus 0,4 s au plus, sinon il est redessiné juste après et les cartes sautent
  await Promise.race([Promise.all([CAM_G_SRC[g] && !camG() ? loadCameosG(g) : 0, window.CallItCourbes ? CallItCourbes.prete(g) : 0]), new Promise(ok => setTimeout(ok, 400))]);
  await souffler();
  const T = window.CallItTendances; if (T && !p.get('q')) while (la() && !T.pret(8)) { if (!IMGS) break; await souffler(); }
  const montent = T && !p.get('q') ? T.images() : [], exemples = p.get('q') || montent.length ? [] : ideesRecherche();
  if (p.get('q') || exemples.some(x => !EX_CACHE.has(x))) {
    while (la() && !ensureHay(8)) await souffler();
    for (const x of exemples) { if (!la()) return false; exampleCard(x); await souffler(); }
  }
  for (let at = 0; la() && at < CARDS.length; await souffler()) for (const fin = performance.now() + 8; at < CARDS.length && performance.now() < fin;) for (let k = 0; k < 128 && at < CARDS.length; k++) price(CARDS[at++]);
  // Les images du haut de l'écran, demandées avant de changer d'écran (0,5 s au plus) : le nom et la carte changent ensemble
  if (la() && !p.get('q')) await Promise.race([Promise.all([...montent, ...exemples.slice(0, 6).map(x => EX_CACHE.get(x))].map(c => { const l = c && imgOrder(c, PKM ? prefLang(c) : 'x')[0]; if (!l) return 0; const im = new Image(); im.src = imgSrc(c, l, 'low'); return im.decode().catch(() => {}); })), new Promise(ok => setTimeout(ok, 500))]);
  return la();
}
// Carte d'un autre jeu ouverte par un lien (24/12/2026) : ses cartes se chargent, puis la page s'affiche. Le jeu choisi (S.game) ne
// change pas. emprunt : le jeu à retrouver (g) et la page quittée pour cette carte. Revenu à cette page ou à un onglet du bas, on le retrouve.
let emprunt = GAME !== S.game ? { g: S.game, page: '' } : null, jeuOuvre = null;
function ouvreJeu(g) { // vrai : la page attend ses cartes
  if (!g || g === GAME) return false;
  const pose = b => {
    if (!emprunt) emprunt = { g: GAME, page: pageAvant }; else if (emprunt.g === g) emprunt = null;
    setGame(b); setTimeout(() => { prepareHay(); fzWarm(); chargerImages(b); if (g === 'pkm') loadCmExtra(b); }, 0);
  };
  if (GAME_MEM.has(g)) { jeuOuvre = null; pose(GAME_MEM.get(g)); return false; }
  const attente = (phrase, bouton) => { app.innerHTML = `<div class="top top-start">${backBtn()}</div><div class="loading"><div class="title">${bouton ? logo(30) : '<span class="cl-mix" style="font-size:30px"></span>'}</div><div class="sub">${esc(phrase)}</div>${bouton || ''}</div>${tabs('')}`; };
  const h = location.hash;
  if (jeuOuvre && jeuOuvre.g === g && jeuOuvre.h === h && app.querySelector('.loading')) return true;
  attente(F('Chargement des cartes {0}…', GAMES[g].name)); window.CallItLogoAnime?.scan(app);
  if (jeuOuvre && jeuOuvre.g === g) { jeuOuvre.h = h; return true; }
  const moi = jeuOuvre = { g, h };
  fetchGame(g).then(b => {
    if (jeuOuvre !== moi) return; jeuOuvre = null;
    if (location.hash === moi.h) { pose(b); render(); } // sinon l'utilisateur est parti ailleurs entre-temps
  }).catch(() => { if (jeuOuvre !== moi) return; jeuOuvre = null; if (location.hash === moi.h) attente(F('Impossible de charger les cartes. Vérifie ta connexion.'), `<button class="btn" data-act="reload">${tr('Recharger')}</button>`); });
  return true;
}
// Mes jeux (Réglages) : seuls ces jeux sont proposés (boutons de l'accueil). Le jeu affiché en fait toujours partie.
// Par défaut, le seul jeu affiché : avec un seul jeu, les boutons de jeu n'apparaissent pas (modèle d'écran du 27/11/2026).
// Sport caché aux nouveaux (04/12/2026, Jérémie) : pas encore de base de cartes ni de cote. Reste visible pour qui
// l'a déjà choisi ou y a rangé des cartes.
const gameShown = k => k !== 'sport' || GAME === 'sport' || (Array.isArray(S.jeux) && S.jeux.includes('sport')) || collection.some(x => String(x.key || '').startsWith('sport:'));
const shownGames = () => Object.entries(GAMES).filter(([k]) => gameShown(k));
function myGames() {
  const j = Array.isArray(S.jeux) ? S.jeux : [];
  return Object.keys(GAMES).filter(k => k === GAME || j.includes(k));
}
