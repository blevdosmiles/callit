/* CallIt! · Indices de prix : sets, Pokémon, tranches. */
'use strict';

let moversCache = null;
function movers() {
  if (moversCache) return moversCache;
  const bonne = c => c.set.reg === 'en' && hasImg(c) && price(c) > 0;
  // Plus fortes hausses et baisses : la liste est faite avec les évolutions (outils/courbes_sets.py : cote à 5 € et plus, au moins
  // 5 prix différents, mouvement confirmé sur plusieurs relevés) ; ici, les cartes qui ont leur image (al : seulement celle d'une autre langue) et une cote assez sûre
  // Seules les cartes de ces deux listes sont regardées (30/12/2026) : lire la cote des 40 000 retardait l'accueil d'un cinquième de seconde
  const voulues = new Set(EVOL ? [...EVOL.haut || [], ...EVOL.bas || []] : []), parCm = new Map();
  if (voulues.size) for (const c of CARDS) if (c.cm && voulues.has(c.cm) && !c.x && !c.al && !parCm.has(c.cm) && bonne(c)) parCm.set(c.cm, c);
  const liste = l => (l || []).map(cm => parCm.get(cm)).filter(c => c && evolSur(c) != null).slice(0, 20).map(c => [c, evolDe(c)]);
  moversCache = { up: liste(EVOL && EVOL.haut), down: liste(EVOL && EVOL.bas) };
  return moversCache;
}
function moverRow([c, d]) {
  return `<a class="line" href="#/carte/${encodeURIComponent(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span></span><span class="px"><b class="num">${eurC(price(c))}</b>${d == null ? '' : `<span class="${d >= 0 ? 'gain' : 'loss'}" style="font-weight:700">${d >= 0 ? '+' : ''}${Math.round(d * 100)} % ${F('en {0} j', moversJours())}</span>`}</span></a>`;
}

/* ---------- Indices de prix (Cardmarket) : valeur cumulée et variation sur 30 jours ---------- */
// Ce qu'une carte apporte à un indice : [sa cote, sa cote il y a 30 jours ou null], ou null si elle ne compte pas. Pokémon : la cote
// CallIt! des cartes qui ont des ventes à 7 et à 30 jours ; autres jeux : la tendance, s'il y a eu des ventes dans les 30 jours. Mêmes
// cartes que dans outils/courbes_sets.py.
function idxM(c) {
  if (c._ix !== undefined) return c._ix;
  let v = 0;
  if (PKM) { const q = quote(c); if (q && q.src === 'moy' && q.m[3] > 0 && q.m[4] > 0) v = q.v; } else if (pf(c, 'avg30') > 0) v = pf(c, 'trend');
  const ch = v > 0 ? evolDe(c) : null;
  return (c._ix = v > 0 ? [v, ch == null ? null : v / (1 + ch)] : null);
}
// Un lien Cardmarket partagé par plusieurs cartes ne compte qu'une fois
const idxUniq = cards => { const vu = new Set(); return cards.filter(c => idxM(c) && !(c.cm && vu.has(c.cm)) && (!c.cm || vu.add(c.cm))); };
// v : cotes additionnées (n cartes) ; ch : la même somme il y a 30 jours, seulement si les cartes dont on sait l'évolution pèsent au moins la moitié
const agg = cards => { let v = 0, vk = 0, v0 = 0, n = 0; for (const c of idxUniq(cards)) { const m = idxM(c); v += m[0]; n++; if (m[1]) { vk += m[0]; v0 += m[1]; } } return { v, ch: v0 && vk >= v / 2 ? vk / v0 - 1 : null, n }; };
// Un set entier : la variation de sa petite courbe (recherche « Par collection »), calculée sur les mêmes cartes et les mêmes relevés
const aggSet = (cards, st) => { const a = agg(cards), e = EVOL && EVOL.sets[st.reg + ':' + st.id]; a.ch = e == null ? null : e / 1000; return a; };
let SIDX = new Map();
function setIndex(sIdx, cartes) {
  if (SIDX.has(sIdx)) return SIDX.get(sIdx);
  const cs = idxUniq(cartes || CARDS.filter(c => c.s === sIdx));
  const top = cs.slice().sort((a, b) => idxM(b)[0] - idxM(a)[0]).slice(0, 3);
  const r = { full: aggSet(cs, DB.sets[sIdx]), top: Object.assign(agg(top), { cards: top }), set: DB.sets[sIdx], s: sIdx };
  SIDX.set(sIdx, r); return r;
}
function setIndexPanel(sIdx) {
  const x = setIndex(sIdx); if (x.full.n < 3) return '';
  return `<div class="pad" style="margin-top:12px"><div class="panel stack" style="gap:10px">
    <div class="between"><b style="font-size:var(--t-m)">Indices de ce set</b><a class="small" href="#/indices">tous les indices</a></div>
    <div class="idx2"><div><div class="small">Set complet · ${x.full.n} cartes</div><div class="num" style="font-weight:700;font-size:var(--t-l)">${eur(x.full.v)}</div><div class="small">${pct(x.full.ch)} ${F('sur {0} j', moversJours())}</div></div>
    <div><div class="small">Top 3 · cartes phares</div><div class="num" style="font-weight:700;font-size:var(--t-l)">${eur(x.top.v)}</div><div class="small">${pct(x.top.ch)} ${F('sur {0} j', moversJours())}</div></div></div>
    <div class="idx3">${x.top.cards.map(c => `<a href="#/carte/${encodeURIComponent(c.key)}">${cimg(c)}<span class="small">${esc(cardName(c))} · ${eurC(idxM(c)[0])}</span></a>`).join('')}</div>
    <div class="small" style="line-height:1.45">Le set complet additionne une carte de chaque : c’est l’indice le plus stable. Le top 3 suit les 3 cartes les plus chères : il réagit plus vite.</div>
  </div></div>`;
}
let IDX = null;
function indices() {
  if (IDX) return IDX;
  // Chaque partie n'est calculée que quand on la regarde (12/12/2026) : les sets prenaient presque tout le temps
  // d'ouverture de l'écran (1,3 s sur un téléphone lent) alors que l'onglet ouvert est Vintage 100.
  let vint = null, sets = null, etat = null;
  IDX = {
    // Pokémon : les 100 cartes vintage les plus chères ; autres jeux (12/12/2026, l'indice était vide) : les 100 cartes les plus chères du jeu
    get vint() { if (!vint) { const v = idxUniq(CARDS.filter(c => (PKM ? isVintage(c) : !c.x) && idxM(c)).sort((a, b) => idxM(b)[0] - idxM(a)[0])).slice(0, 100); vint = Object.assign(agg(v), { cards: v }); } return vint; },
    get sets() { while (!this.setsEtape(Infinity)); return sets; },
    // Calcul par morceaux (13/12/2026, demande de Jérémie) : l'écran montre les sets déjà calculés pendant que le reste se fait
    setsEtape(budget) {
      if (sets) return true;
      if (!etat) {
        const bySet = new Map(), tous = new Map();
        for (const c of CARDS) { (tous.get(c.s) || tous.set(c.s, []).get(c.s)).push(c); if (c.x || c.set.reg !== 'en') continue; (bySet.get(c.s) || bySet.set(c.s, []).get(c.s)).push(c); }
        etat = { groupes: [...bySet.values()], tous, i: 0, faits: [] };
        if (budget !== Infinity) return false;
      }
      const fin = performance.now() + budget;
      while (etat.i < etat.groupes.length && performance.now() < fin) {
        const cs = etat.groupes[etat.i++], x = Object.assign(aggSet(cs, cs[0].set), { set: cs[0].set, s: cs[0].s, top: setIndex(cs[0].s, etat.tous.get(cs[0].s)).top });
        if (x.n >= 15) etat.faits.push(x);
      }
      if (etat.i < etat.groupes.length) return false;
      sets = etat.faits; etat = null; return true;
    },
    setsPartiel: () => etat && { faits: etat.faits, i: etat.i, n: etat.groupes.length },
    setsPret: () => !!sets
  }; // les Pokémon : pokeIdx()
  return IDX;
}
/* Cote par Pokémon (29/11/2026, demande de Jérémie) : la cote moyenne de ses 10 cartes les plus chères (versions anglaises,
   un lien Cardmarket compté une fois), et sa variation (varGroupe). Un Pokémon n'est classé en hausse ou en baisse que si au moins 5 de ses 10 cartes se vendent
   assez pour compter, et si sa cote moyenne fait au moins 2 € : sinon une seule vente ferait le classement.
   Variation d'un groupe (Pokémon, dresseur, tranche de prix) : la médiane des évolutions de ses cartes, une seule carte qui s'envole ne fait
   pas le classement. Du 29/11 au 25/12/2026, faute de relevés assez anciens, c'était les ventes de la semaine contre celles du mois
   (choix de Jérémie, « plus stable ») : Rayquaza y montait de 32 % alors que ses cartes avaient perdu 10 %. */
const POKE_TOP = 10, POKE_MIN = 5, POKE_MIN_V = 2;
// Évolution d'une carte dans un groupe : sans les mouvements qui tiennent à un seul relevé ni les liens Cardmarket en double
const evolGroupe = c => (evolSeul(c) || DUP_CM.has(c.cm) ? null : evolDe(c));
function varGroupe(cards) {
  const a = cards.map(evolGroupe).filter(x => x != null).sort((x, y) => x - y), n = a.length;
  return { ch: n ? (n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : null, k: n };
}
/* Onglet des indices déjà calculé ? Sinon l'écran s'affiche tout de suite avec « Calcul en cours… »,
   le calcul se fait juste après (idxPrepare), puis les résultats remplacent le symbole. */
function idxPret() {
  if (idxTab === 'sets') return !!(IDX && IDX.setsPret());
  if (idxTab === 'pokemon' || idxTab === 'dresseurs') return !PKM || pokeDuCache();
  if (idxTab === 'prix') return tranchesPretes();
  return true;
}
let idxPrepT = 0;
function idxPrepare() {
  clearTimeout(idxPrepT);
  // deux images d'écran pour que le symbole soit bien affiché avant le calcul (qui bloque la page un moment)
  requestAnimationFrame(() => { idxPrepT = setTimeout(() => {
    if (app.dataset.r !== 'indices' || idxPret()) return;
    if (idxTab === 'sets') { // par morceaux de 12 ms : la page reste vivante et les sets s'affichent au fur et à mesure
      let vu = 0;
      const pas = () => {
        if (app.dataset.r !== 'indices' || idxTab !== 'sets') return;
        if (indices().setsEtape(12)) { ixPartiel(true); return; } // la fin : les lignes finissent de se ranger, puis l'écran complet
        if (performance.now() - vu > 140) { vu = performance.now(); ixPartiel(); }
        idxPrepT = setTimeout(pas, 0);
      };
      pas(); return;
    }
    if (idxTab === 'pokemon' || idxTab === 'dresseurs') { // par morceaux : la page reste vivante pendant le calcul
      const pas = () => {
        if (app.dataset.r !== 'indices' || (idxTab !== 'pokemon' && idxTab !== 'dresseurs')) return;
        if (pokeEtape(12)) { render(true); return; }
        idxPrepT = setTimeout(pas, 0);
      };
      pas(); return;
    }
    const pas = () => { if (app.dataset.r !== 'indices' || idxTab !== 'prix') return; if (tranchesEtape(12)) { render(true); return; } idxPrepT = setTimeout(pas, 0); };
    pas();
  }, 16); });
}
/* Un onglet touché avant que son calcul soit fini (25/12/2026) : il s'allume tout de suite, et l'écran d'avant reste le temps du calcul
   (0,9 s au plus) au lieu d'une page presque vide avec « Calcul en cours… ». « Par set » garde ses lignes qui arrivent une à une. */
let idxTour = 0;
function idxChange(b) {
  if (b.dataset.v !== idxTab) IXFLIP = ixPodAvant();
  idxTab = b.dataset.v;
  const no = ++idxTour, fin = performance.now() + 900, fini = () => idxPret() || idxTab === 'sets' || performance.now() > fin;
  if (!b.closest('.face') || fini()) { render(); return; }
  b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  const pas = () => { if (no !== idxTour || app.dataset.r !== 'indices') return; if (idxTab === 'prix') tranchesEtape(12); else pokeEtape(12); if (fini()) render(); else setTimeout(pas, 0); };
  setTimeout(pas, 0);
}
/* Onglets suivants calculés d'avance (13/12/2026, « le passage de Vintage 100 à Par set
   n'est toujours pas fluide ») : les sets par petits morceaux. Le toucher sur
   « Par set » affiche alors tout de suite le résultat, sans « Calcul en cours… ». */
let idxAvT = 0;
function idxAvance() {
  // Pas par requestIdleCallback : la nébuleuse anime l'écran sans arrêt et les temps morts n'arrivaient que toutes les 3 s.
  // Morceaux de 8 ms toutes les 24 ms, après le tracé des courbes : l'écran garde ses images, les sets sont prêts en 2 à 3 s.
  if (idxAvT || (IDX && IDX.setsPret() && tranchesPretes())) return; // les Pokémon : pokeFond()
  const pas = () => {
    idxAvT = 0;
    if (app.dataset.r !== 'indices') return;
    const I = indices();
    if (I.setsPret()) { if (tranchesEtape(8)) return; } else if (idxTab !== 'sets') I.setsEtape(8); // puis « Par prix »
    idxAvT = setTimeout(pas, 24);
  };
  idxAvT = setTimeout(pas, 1200);
}
let PIDX = null;
/* 13/12/2026 (« le chargement des cartes Dresseurs est long ») : le calcul passe sur les ~57 000 cartes anglaises
   (0,1 s sur ordinateur, ~1 s sur téléphone, page figée pendant ce temps). Il se fait maintenant par petits morceaux
   (pokeEtape) : en fond dès qu'on ouvre les Indices, pour que Par Pokémon et Dresseurs soient prêts au toucher. */
let PETAT = null;
/* 13/12/2026 (idée de Jérémie : « garder en mémoire les 10 plus hauts du précédent top ») : une fois calculés, les classements
   affichés (10 hausses, 10 baisses, 10 plus cotés, Pokémon et Dresseurs) sont gardés sur l'appareil avec la date du guide de prix.
   Tant que le guide ne change pas (une fois par jour), ils s'affichent tout de suite, sans aucun calcul. */
const PIDX_K = 'pidx2', pidxCle = () => priceDate() + '|' + (EVOL ? EVOL.du : '');
function pokeGarde() {
  const pk = x => ({ d: x.dex, k: x.nom, c: x.cards.map(c => c.key), n: x.n, a: x.avg, h: x.ch });
  const dix = o => ({ up: o.up.slice(0, 10).map(pk), down: o.down.slice(0, 10).map(pk), all: o.all.slice().sort((a, b) => b.avg - a.avg).slice(0, 10).map(pk) });
  try { localStorage.setItem(STORE + PIDX_K, JSON.stringify({ p: pidxCle(), n: DB.cards.length, ...dix(PIDX), mo: PIDX.mo.map(pk), dr: dix(PIDX.dr) })); } catch (e) { /* appareil plein : on recalculera */ }
}
function pokeDuCache() {
  if (PIDX) return true;
  if (PETAT || !PKM) return false;
  const j = load(PIDX_K, null);
  if (!j || !j.dr || !j.mo || !priceDate() || j.p !== pidxCle() || j.n !== DB.cards.length) return false; // la base seule : les cartes hors base, ajoutées ensuite, ne comptent pas
  const un = x => { const cards = x.c.map(k => BYKEY.get(k)).filter(Boolean); if (!cards.length) return null;
    return { dex: x.d, nom: x.k, name: x.d ? speciesName(x.d) || cardName(cards[0]) : cardName(cards[0]), cards, n: x.n, avg: x.a, ch: x.h }; };
  const L = a => (a || []).map(un).filter(Boolean);
  PIDX = { all: L(j.all), up: L(j.up), down: L(j.down), mo: L(j.mo), dr: { all: L(j.dr.all), up: L(j.dr.up), down: L(j.dr.down) }, cache: true };
  return true;
}
function pokeEtape(ms) {
  if (pokeDuCache()) return true;
  if (!PETAT || PETAT.cards !== CARDS) PETAT = { cards: CARDS, i: 0, byDex: new Map(), byName: new Map() };
  const E = PETAT, fin = performance.now() + ms, N = CARDS.length;
  while (E.i < N) {
    const c = CARDS[E.i++];
    if (!c.x && c.set.reg === 'en') {
      if (c.dex) { if (idxM(c)) (E.byDex.get(c.dex) || E.byDex.set(c.dex, []).get(c.dex)).push(c); }
      // Dresseurs (29/11/2026) : la base ne dit pas quel Pokémon est dessiné sur une carte Dresseur ; on les regroupe par nom
      // (Lilie, Cynthia, Ultra Ball…), avec la même règle (top 10, au moins 5 cartes). Les Énergies ne comptent pas.
      else if (c.n.en && !/\bEnergy\b/i.test(c.n.en) && idxM(c)) (E.byName.get(c.n.en) || E.byName.set(c.n.en, []).get(c.n.en)).push(c);
    }
    if (!(E.i & 511) && performance.now() > fin) return false;
  }
  PETAT = null;
  const all = [];
  for (const [dex, cs] of E.byDex) {
    const top = idxUniq(cs).sort((a, b) => idxM(b)[0] - idxM(a)[0]).slice(0, POKE_TOP);
    if (top.length < POKE_MIN) continue;
    const a = agg(top), g = varGroupe(top), avg = a.v / a.n;
    all.push({ dex, name: speciesName(dex) || cardName(top[0]), cards: top, n: a.n, avg, ch: g.k >= POKE_MIN && avg >= POKE_MIN_V ? g.ch : null });
  }
  const l = all.filter(x => x.ch != null).sort((a, b) => b.ch - a.ch);
  const dr = [];
  for (const [k, cs] of E.byName) {
    const top = idxUniq(cs).sort((a, b) => idxM(b)[0] - idxM(a)[0]).slice(0, POKE_TOP);
    if (top.length < POKE_MIN) continue;
    const a = agg(top), g = varGroupe(top), avg = a.v / a.n;
    dr.push({ nom: k, name: cardName(top[0]), cards: top, n: a.n, avg, ch: g.k >= POKE_MIN && avg >= POKE_MIN_V ? g.ch : null });
  }
  const ld = dr.filter(x => x.ch != null).sort((a, b) => b.ch - a.ch);
  PIDX = { all, up: l.filter(x => x.ch > 0.01), down: l.filter(x => x.ch < -0.01).reverse(),
    dr: { all: dr, up: ld.filter(x => x.ch > 0.01), down: ld.filter(x => x.ch < -0.01).reverse() } };
  PIDX.mo = PIDX.up.filter(x => x.avg >= 10).slice(0, 5);
  if (EVOL) pokeGarde();
  if (app.querySelector('.vogue-att')) setTimeout(vogueArrive, 0);
  return true;
}
function pokeIdx() {
  if (!PIDX) pokeEtape(Infinity);
  return PIDX;
}
/* En fond, chez tout le monde (13/12/2026, demande de Jérémie) : dès que les cartes et le guide du jour sont là, le calcul se fait
   par petits morceaux quand le téléphone n'a rien d'autre à faire, quel que soit l'écran ; le résultat est gardé sur l'appareil
   (pokeGarde), donc ça n'arrive qu'une fois par guide de prix. Sur les Indices : plus vite (morceaux de 8 ms), et après les sets. */
let pokeFondT = 0;
function pokeFond() {
  if (!PKM || pokeFondT || typeof CARDS === 'undefined' || !CARDS.length || !(PRIX && PRIX.guide) || pokeDuCache()) return; // attendre le guide du jour
  const pas = d => {
    pokeFondT = 0;
    if (PIDX || !PKM) return;
    const ici = app.dataset.r === 'indices';
    if ((ici && idxTab === 'sets' && IDX && !IDX.setsPret()) || (window.callitBusy && window.callitBusy())) { pokeFondT = setTimeout(pas, 500); return; } // les sets ou un live d'abord
    // Une place attend sur l'accueil : un appareil occupé par les animations avance quand même (30/12/2026 ; sinon 5 ms toutes les 3 s)
    const vite = ici || !!app.querySelector('.vogue-att');
    pokeEtape(vite && d && d.didTimeout ? 24 : ici ? 8 : 5);
    if (!PIDX) pokeFondT = window.requestIdleCallback ? requestIdleCallback(pas, { timeout: vite ? 200 : 3000 }) : setTimeout(pas, vite ? 16 : 60);
  };
  pokeFondT = setTimeout(pas, app.dataset.r === 'indices' ? 400 : app.querySelector('.vogue-att') ? 1200 : 3000); // après l'affichage de l'écran et de ses animations
}
/* Évolution des prix par tranche (29/11/2026) : toutes les cartes cotées (versions anglaises), rangées selon leur cote dans
   la devise affichée. Variation de la tranche : celle de la carte du milieu (varGroupe). */
const TRANCHES = [5, 10, 25, 50, 100, 250, 500];
let TIDX = null, tranchesAt = 0;
const tranchesPretes = () => !PKM || !!(TIDX && TIDX.cur === userCur());
// Les cotes d'abord, par petits morceaux (chaque carte garde la sienne), puis le classement, court
function tranchesEtape(ms) {
  if (tranchesPretes()) return true;
  for (const fin = performance.now() + ms; tranchesAt < CARDS.length;) { const c = CARDS[tranchesAt++]; if (!c.x && c.set.reg === 'en') idxM(c); if (!(tranchesAt & 255) && performance.now() > fin) return false; }
  tranchesIdx(); return true;
}
function tranchesIdx() {
  if (TIDX && TIDX.cur === userCur()) return TIDX;
  const T = TRANCHES.map(t => t * echDevise()), cs = idxUniq(CARDS.filter(c => !c.x && c.set.reg === 'en')), b = T.length + 1;
  const g = Array.from({ length: b }, () => []);
  for (const c of cs) { const u = toUser(idxM(c)[0]); let i = T.findIndex(t => u < t); if (i < 0) i = b - 1; g[i].push(c); }
  const m = v => money(v, null, 0);
  TIDX = g.map((cards, i) => {
    const a = agg(cards), ev = cards.map(evolGroupe), up = ev.filter(x => x > 0.05).length, dn = ev.filter(x => x != null && x < -0.05).length;
    const label = i === 0 ? F('Moins de {0}', m(T[0])) : i === b - 1 ? F('Plus de {0}', m(T[b - 2])) : F('{0} à {1}', m(T[i - 1]), m(T[i]));
    return { label, n: a.n, ch: varGroupe(cards).ch, up, dn };
  });
  TIDX.cur = userCur();
  return TIDX;
}
// Ligne d'une tranche de prix
const trancheRow = t => `<div class="line"><span class="mid"><b>${esc(t.label)}</b><span>${F('{0} cartes · {1} en hausse, {2} en baisse', t.n.toLocaleString(LOCALE), t.up.toLocaleString(LOCALE), t.dn.toLocaleString(LOCALE))}</span></span><span class="px">${pct(t.ch)}</span></div>`;
// Accueil : seulement le Pokémon en vogue (celui dont le top 10 monte le plus, parmi ceux à 10 € de cote moyenne ou plus :
// en dessous, quelques centimes suffisaient pour passer premier ; 28/12/2026, Jérémie)
// Le calcul lit toutes les cartes : tant qu'il n'est pas fait pour les prix du jour, l'accueil s'affiche sans l'attendre (30/12/2026). Le bloc
// d'hier reste en place, ou une forme grise à la première visite ; vogueArrive met le bon, dès que pokeFond a fini.
function pokeVogueBlock() {
  if (!PKM || !window.CallItPortes) return '';
  if (!pokeDuCache() && PRIX && PRIX.guide) { // sans relevé du jour, pokeFond ne calcule rien : fait ici
    const e = app.querySelector('.acr-v'); if (!e) return '<section class="sk acr acr-v vogue-att" aria-hidden="true"></section>';
    const c = e.cloneNode(true); c.classList.add('vogue-att'); return c.outerHTML;
  }
  const x = pokeIdx().mo[0];
  return x ? CallItPortes.vogue(x) : '';
}
function vogueArrive() {
  const e = app.querySelector('.vogue-att'); if (!e || !PIDX) return;
  const h = pokeVogueBlock(); if (h) e.outerHTML = h; else (e.closest('.hb-l') || e).remove();
  if (app.dataset.r === '') keepHome();
}
const pct = ch => { if (ch == null) return '—'; const r = Math.round(ch * 1000) / 10; return r === 0 ? `<span style="font-weight:700">0 %</span>` : `<span class="${r > 0 ? 'gain' : 'loss'}" style="font-weight:700">${r > 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %</span>`; };
let idxTab = 'vintage';
// Ligne d'un set (13/12/2026, plus de relief) : rang, vignette de sa carte phare, et une barre qui montre l'ampleur de la variation
const ixSetLigne = (x, i) => `<a class="line ix-sl" href="#/recherche?set=${x.s}">${i != null ? `<span class="ix-slrk num">${i + 1}</span>` : ''}<span class="thumb">${cimg(x.top.cards[0])}</span><span class="mid"><b>${esc(setName(x.set))}</b><span>${esc(year(x.set))} · ${x.n} cartes · top 3 : ${eur(x.top.v)}</span>${x.ch != null ? `<span class="ix-slbar ${x.ch < 0 ? 'bas' : 'haut'}"><i style="width:${Math.max(3, Math.min(100, Math.abs(x.ch) * 200)).toFixed(0)}%"></i></span>` : ''}</span><span class="px"><b class="num">${eur(x.v)}</b>${pct(x.ch)}</span></a>`;
// Podium (13/12/2026, demande de Jérémie) : les 3 plus fortes hausses du mois sur des marches, dans le bandeau sombre.
// Même podium dans Par set, Par Pokémon et Dresseurs ; d'un onglet à l'autre, chaque carte se retourne et laisse place à la nouvelle.
const ixPodium = l => { if (!l.length) return '';
  const marche = (x, r) => !x ? '<span class="ixp-col"></span>' : `<a class="ixp-col ixp-r${r}" href="${x.href}"><span class="ixp-carte">${cimg(x.card, { big: r === 1, eager: true })}</span><b class="ixp-nom">${esc(x.name)}</b><span class="ixp-ch">${pct(x.ch)}</span><span class="ixp-marche"><span>${r}</span></span></a>`;
  return `<div class="pad"><div class="panel ix-sombre ix-podium"><span class="aa-bg" aria-hidden="true"></span><h2 class="ix-nom">${tr('Plus fortes hausses du mois')}</h2><div class="ixp-scene">${marche(l[1], 2)}${marche(l[0], 1)}${marche(l[2], 3)}</div></div></div>`; };
const ixPodSets = l => ixPodium(l.map(x => ({ href: '#/recherche?set=' + x.s, card: x.top.cards[0], name: setName(x.set), ch: x.ch })));
const pokeHref = x => x.dex ? '#/recherche?dex=' + x.dex : '#/recherche?q=' + encodeURIComponent(x.name);
const ixPodPoke = l => ixPodium(l.map(x => ({ href: pokeHref(x), card: x.cards[0], name: x.name, ch: x.ch })));
// Ligne Pokémon / Dresseur des indices : rang et barre de variation, comme Par set
const ixPokeLigne = (x, i) => `<a class="line ix-sl" href="${pokeHref(x)}"><span class="ix-slrk num">${i + 1}</span><span class="thumb">${cimg(x.cards[0])}</span><span class="mid"><b>${esc(x.name)}</b><span>${F('Top {0} : cote moyenne', x.n)}</span>${x.ch != null ? `<span class="ix-slbar ${x.ch < 0 ? 'bas' : 'haut'}"><i style="width:${Math.max(3, Math.min(100, Math.abs(x.ch) * 200)).toFixed(0)}%"></i></span>` : ''}</span><span class="px"><b class="num">${eurC(x.avg)}</b>${pct(x.ch)}</span></a>`;
let IXFLIP = null;
/* Un bandeau sombre n'apparaît jamais par l'opacité (13/12/2026, « pourquoi ce flash ») : sur le fond clair, un fondu depuis 0
   fait passer le bloc par le blanc. Le fond du bandeau est là tout de suite, seul son contenu arrive en fondu
   (l'opacité tourne à part : elle continue même quand la page calcule, comme les courbes de Vintage 100). */
function ixRevele(el) {
  if (!el || calmMotion()) return;
  [...el.children].filter(c => !c.classList.contains('aa-bg')).forEach(c => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out', fill: 'backwards' }));
}
// avant de changer d'onglet : on garde le podium affiché (l'élément lui-même : sa nébuleuse continue de tourner)
function ixPodAvant() {
  if (calmMotion()) return null;
  const pod = document.querySelector('#app .ix-sombre'); // le podium, ou le bandeau de Vintage 100
  // où sont les cartes et le bandeau avant le changement : après, l'ancien bandeau n'est plus dans la page
  return { pod, listes: !!document.querySelector('#app .sect'), cartes: pod ? ixCartesPos(pod) : [], h: pod ? pod.offsetHeight : 0 };
}
/* après (13/12/2026, « trop brut ») : l'ancien podium reste par-dessus le nouveau ; ses cartes tournent jusqu'à la tranche,
   puis il s'efface en fondu (la nébuleuse passe doucement à celle du nouveau 1er) pendant que les nouvelles cartes finissent le tour.
   Les listes en dessous glissent légèrement en apparaissant. */
function ixPodFlip() {
  const av = IXFLIP; IXFLIP = null; if (!av) return false;
  const doux = { easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' };
  const neuf = document.querySelector('#app .ix-sombre'), vieux = av.pod;
  if (!neuf || !vieux) { ixRevele(neuf); return true; }
  if (!neuf.classList.contains('ix-podium') || !vieux.classList.contains('ix-podium')) { ixBandeauVers(vieux, neuf, av); return true; }
  document.querySelectorAll('#app .sect, #app .sect + .list, #app .list').forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 140 + Math.min(i, 4) * 40, ...doux }));
  // l'ancien par-dessus, à la même place
  const hote = neuf.parentNode; hote.style.position = 'relative';
  Object.assign(vieux.style, { position: 'absolute', left: neuf.offsetLeft + 'px', top: neuf.offsetTop + 'px', width: neuf.offsetWidth + 'px', height: neuf.offsetHeight + 'px', margin: 0, zIndex: 2, pointerEvents: 'none' });
  hote.appendChild(vieux);
  [1, 2, 3].forEach((r, k) => {
    const d = k * 80, vc = vieux.querySelector(`.ixp-r${r} .ixp-carte`), nc = neuf.querySelector(`.ixp-r${r} .ixp-carte`);
    vieux.querySelectorAll(`.ixp-r${r} .ixp-nom, .ixp-r${r} .ixp-ch`).forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: d, easing: 'ease-in', fill: 'forwards' }));
    if (vc) vc.animate([{ transform: 'perspective(700px) rotateY(0)' }, { transform: 'perspective(700px) rotateY(90deg) scale(1.04)' }], { duration: 280, delay: d, easing: 'cubic-bezier(.55,0,.8,.4)', fill: 'forwards' });
    if (nc) nc.animate([{ transform: 'perspective(700px) rotateY(-90deg) scale(1.04)', opacity: 0 }, { transform: 'perspective(700px) rotateY(-90deg) scale(1.04)', opacity: 1, offset: .01 }, { transform: 'perspective(700px) rotateY(0)', opacity: 1 }], { duration: 380, delay: 280 + d, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'backwards' });
    neuf.querySelectorAll(`.ixp-r${r} .ixp-nom, .ixp-r${r} .ixp-ch`).forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 360 + d, easing: 'ease-out', fill: 'backwards' }));
  });
  // le fond : l'ancien s'efface sur le nouveau (les marches et le titre sont les mêmes, rien ne bouge)
  vieux.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 260, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => vieux.remove();
  return true;
}
/* Vintage 100 ↔ podium (13/12/2026, « tes fondus sur les images, ça fait très cheap », « vieux flash », « très haché »,
   « toujours en continu, cette impression de flow ») : un seul mouvement. Les cartes de l'ancien bandeau volent jusqu'à la place
   des nouvelles (n° 1 vers n° 1…) et se retournent en arrivant sur la nouvelle carte ; le fond du bandeau se resserre ou
   s'allonge jusqu'à la nouvelle hauteur, la liste en dessous le suit. Tout en transform/opacity : le navigateur le joue
   même quand la page calcule (nébuleuse, courbes). Aucune image en fondu ; seuls les textes. */
// Cartes d'un bandeau, rangées n° 1, 2, 3 : centre à l'écran, taille sans rotation, angle
function ixCartesPos(band) {
  const pod = band.classList.contains('ix-podium');
  const els = pod ? [1, 2, 3].map(r => band.querySelector(`.ixp-r${r} .ixp-carte`)) : [0, 1, 2].map(i => band.querySelector(`.ix-f${i} .cimg`));
  return els.map(el => {
    if (!el) return null;
    const r = el.getBoundingClientRect(); let a = 0, k = 1;
    const f = el.closest('.ix-f');
    if (f) { const m = new DOMMatrix(getComputedStyle(f).transform); a = Math.atan2(m.b, m.a) * 180 / Math.PI; k = Math.hypot(m.a, m.b); }
    return { el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: el.offsetWidth * k, h: el.offsetHeight * k, a };
  });
}
function ixBandeauVers(vieux, neuf, av) {
  const D = 620, doux = 'cubic-bezier(.45,.05,.25,1)', h0 = av.h || vieux.offsetHeight, h1 = neuf.offsetHeight, ky = h0 / h1;
  // le fond : l'ancien passe SOUS le nouveau (dont le fond est retiré le temps du mouvement) et se resserre jusqu'à sa hauteur ;
  // le fond du nouveau apparaît par-dessus lui, sous les cartes et les textes : aucune carte n'est vue en transparence
  const fond = neuf.querySelector('.aa-bg'), hote = neuf.parentNode; hote.style.position = 'relative';
  Object.assign(vieux.style, { position: 'absolute', left: neuf.offsetLeft + 'px', top: neuf.offsetTop + 'px', width: neuf.offsetWidth + 'px', height: h0 + 'px', margin: 0, zIndex: 0, pointerEvents: 'none', transformOrigin: '50% 0' });
  hote.insertBefore(vieux, neuf); neuf.style.zIndex = 1; neuf.style.background = 'transparent';
  [...vieux.children].forEach(c => { if (!c.classList.contains('aa-bg')) c.style.visibility = 'hidden'; }); // ses cartes volent à part
  const fin = () => { vieux.remove(); neuf.style.background = ''; neuf.style.zIndex = ''; };
  vieux.animate([{ transform: 'none' }, { transform: `scaleY(${1 / ky})` }], { duration: D, easing: doux, fill: 'forwards' });
  // bandeau qui s'allonge (podium → Vintage 100) : le nouveau est coupé au bas de l'ancien, qui descend avec lui
  const rr = getComputedStyle(neuf).borderTopLeftRadius || '0px';
  if (h1 > h0) neuf.animate([{ clipPath: `inset(0 0 ${h1 - h0}px 0 round ${rr})` }, { clipPath: `inset(0 0 0 0 round ${rr})` }], { duration: D, easing: doux });
  if (fond) fond.animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 }], { duration: D + 120, easing: 'ease-in-out', fill: 'backwards' }).onfinish = fin; else setTimeout(fin, D + 120);
  // la liste en dessous suit le bas du bandeau
  [...hote.parentNode.children].filter(el => el !== hote && !el.matches('.tabs, .barre-ordi') && hote.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).slice(0, 6) // pas la barre du menu
    .forEach(el => el.animate([{ transform: `translateY(${h0 - h1}px)` }, { transform: 'none' }], { duration: D, easing: doux }));
  // les cartes : chacune vole de son ancienne place à la nouvelle, puis se retourne sur la nouvelle
  const de = av.cartes || [], vers = ixCartesPos(neuf), vol = D * 0.72;
  vers.forEach((b, i) => {
    if (!b) return;
    const a = de[i];
    b.el.animate([{ transform: 'perspective(700px) rotateY(-90deg)', opacity: 0 }, { transform: 'perspective(700px) rotateY(-90deg)', opacity: 1, offset: .01 }, { transform: 'perspective(700px) rotateY(0)', opacity: 1 }], { duration: D - vol + 120, delay: vol + i * 30, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'backwards' });
    if (!a) return;
    const o = document.createElement('div');
    o.className = 'ix-vol'; o.appendChild(a.el.cloneNode(true));
    Object.assign(o.style, { left: (b.cx - b.w / 2) + 'px', top: (b.cy - b.h / 2) + 'px', width: b.w + 'px', height: b.h + 'px' });
    document.body.appendChild(o);
    const dx = a.cx - b.cx, dy = a.cy - b.cy, k = a.w / b.w;
    o.animate([
      { transform: `translate(${dx}px, ${dy}px) rotate(${a.a}deg) scale(${k})` },
      { transform: `translate(0, 0) rotate(${b.a}deg) scale(1)`, offset: vol / (vol + 140) },
      { transform: `rotate(${b.a}deg) perspective(700px) rotateY(90deg)` }
    ], { duration: vol + 140 + i * 30, easing: doux, fill: 'forwards' }).onfinish = () => o.remove();
  });
  // les textes : l'ancien s'efface tout de suite, le nouveau arrive à la fin
  [...neuf.children].filter(c => !c.classList.contains('aa-bg')).forEach(c => {
    if (c.querySelector('.ixp-carte, .ix-f')) c.querySelectorAll('.ixp-nom, .ixp-ch, .ix-topn, .ixp-marche, h2').forEach(t => t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: D - 160, easing: 'ease-out', fill: 'backwards' }));
    else c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: D - 220, easing: 'ease-out', fill: 'backwards' });
  });
}
/* Pendant le calcul des sets (13/12/2026, demande de Jérémie : « une par une, et qu'elles se rangent ») : les meilleures hausses
   déjà trouvées arrivent une ligne à la fois ; quand une nouvelle passe devant, les autres glissent pour lui faire place.
   À la fin, le logo se replie et l'écran complet prend la place sans que la liste bouge. */
let IXP = null;
function ixPartiel(fini) {
  const P = IDX && (fini ? { faits: IDX.sets, i: IDX.sets.length, n: IDX.sets.length } : IDX.setsPartiel()), box = document.getElementById('ixpartiel');
  if (!box) { if (fini && app.dataset.r === 'indices') render(true); return; }
  if (!P) return;
  if (!IXP || IXP.box !== box) {
    box.innerHTML = `<div class="sect between"><h2 class="h2" style="font-family:var(--sans)">En hausse</h2><span class="small ixp-n"></span></div><div class="list"></div>`;
    IXP = { box, list: box.querySelector('.list'), n: box.querySelector('.ixp-n'), rows: new Map(), cible: [], t: 0, fini: false };
  }
  IXP.cible = P.faits.filter(x => x.ch != null).sort((a, b) => b.ch - a.ch).slice(0, 10);
  IXP.n.textContent = fini ? '' : F('{0} sets sur {1}', P.i, P.n);
  IXP.fini = !!fini;
  if (!IXP.t) ixpPas();
}
function ixpPas() {
  const X = IXP; X.t = 0;
  if (!X.box.isConnected || app.dataset.r !== 'indices' || idxTab !== 'sets') { IXP = null; return; }
  const doux = !calmMotion(), cles = X.cible.map(x => x.s), rang = new Map(cles.map((k, i) => [k, i]));
  const affiches = [...X.rows.keys()], manque = X.cible.find(x => !X.rows.has(x.s)), dehors = affiches.filter(k => !rang.has(k));
  if (!manque && !dehors.length) {
    // tout est à sa place : on attend la suite du calcul, ou c'est la fin
    if (X.fini) ixpFin(); return;
  }
  const avant = new Map([...X.rows].map(([k, el]) => [k, el.getBoundingClientRect().top]));
  // une seule chose par pas : une ligne qui sort (si la liste est pleine) et/ou une ligne qui entre
  if (dehors.length && (manque ? X.rows.size >= 10 : true)) { const k = dehors[dehors.length - 1]; X.rows.get(k).remove(); X.rows.delete(k); }
  let neuf = null;
  if (manque && X.rows.size < 10) { const t = document.createElement('template'); t.innerHTML = ixSetLigne(manque, 0); neuf = t.content.firstElementChild; X.rows.set(manque.s, neuf); }
  [...X.rows.entries()].sort((a, b) => (rang.get(a[0]) ?? 99) - (rang.get(b[0]) ?? 99)).forEach(([, el], i) => { X.list.appendChild(el); const rk = el.querySelector('.ix-slrk'); if (rk) rk.textContent = i + 1; });
  if (doux) {
    X.rows.forEach((el, k) => {
      if (el === neuf) { el.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); return; }
      const d = avant.get(k) - el.getBoundingClientRect().top;
      if (Math.abs(d) > 1) el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.25,1)' });
    });
  }
  X.t = setTimeout(ixpPas, doux ? 75 : 0);
}
function ixpFin() {
  const X = IXP; IXP = null;
  const avant = new Map([...document.querySelectorAll('#ixpartiel .ix-sl')].map(el => [el.getAttribute('href'), el.getBoundingClientRect().top]));
  if (app.dataset.r !== 'indices') return;
  const flip = !!IXFLIP;
  render(true);
  if (calmMotion() || !avant.size || !X) return;
  // le podium arrive à la place du logo (les 3 premiers y montent), les lignes suivantes glissent de leur ancienne place à la nouvelle
  const pod = document.querySelector('.ix-podium');
  if (pod && !flip) {
    ixRevele(pod);
    pod.querySelectorAll('.ixp-col').forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: [140, 40, 240][i], easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' }));
  }
  const premiere = document.querySelector('#app .sect + .list');
  document.querySelectorAll('#app .ix-sl').forEach(el => {
    if (!premiere || !premiere.contains(el)) return;
    const y = avant.get(el.getAttribute('href')); if (y == null) return;
    el.animate([{ transform: `translateY(${y - el.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.25,1)' });
  });
  [...document.querySelectorAll('#app .sect, #app .sect + .list')].slice(2).forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 160, easing: 'ease-out', fill: 'backwards' }));
}
const IX_INFO = {
  sets: 'Deux indices par set : le set complet (une carte de chaque, version anglaise) et le top 3 (ses trois cartes les plus chères), avec leur variation sur un mois, d’après nos relevés de chaque matin.',
  dresseurs: 'Les cartes Dresseur regroupées par nom (Lilie, Cynthia, Ultra Ball…) : la cote moyenne de leurs 10 cartes les plus chères (versions anglaises). L’évolution sur un mois est celle de la carte du milieu, d’après nos relevés de chaque matin.',
  prix: 'Toutes les cartes cotées (versions anglaises), rangées selon leur cote. L’évolution sur un mois est celle de la carte du milieu de chaque tranche, d’après nos relevés de chaque matin.',
  pokemon: 'Pour chaque Pokémon : la cote moyenne de ses 10 cartes les plus chères (versions anglaises). L’évolution sur un mois est celle de la carte du milieu, d’après nos relevés de chaque matin.',
};
// Explication de l'onglet (13/12/2026, demande de Jérémie : la cacher un peu) : un petit (i) à droite du titre ouvre une feuille
function ixInfo() {
  const t = IX_INFO[idxTab]; if (!t) return;
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(tr('Comment c’est calculé ?'))}</b><p style="margin:0;line-height:1.5;color:var(--text2)">${t}</p><div class="btns"><button class="btn primary ink" value="ok">${esc(tr('J’ai compris'))}</button></div></form>`;
  document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal();
}
function viewIndices() {
  const I = indices();
  const tabsH = [['vintage', PKM ? 'Vintage 100' : 'Top 100'], ['sets', 'Par set'], ['pokemon', 'Par Pokémon'], ['dresseurs', 'Dresseurs'], ['prix', 'Par prix']].filter(t => PKM || t[0] === 'vintage' || t[0] === 'sets').map(([k, l]) => `<button data-act="idx" data-v="${k}" aria-pressed="${idxTab === k}">${l}</button>`).join('');
  if (!PKM && idxTab !== 'vintage' && idxTab !== 'sets') idxTab = 'vintage'; // onglets propres à Pokémon
  let body = '';
  if (!idxPret() && idxTab === 'sets') body = `<div class="ix-calcul ix-calcul-court" role="status"><span class="cl-mix" style="font-size:26px"></span>${tr('Calcul en cours…')}</div><div id="ixpartiel" aria-live="off"></div>`;
  else if (!idxPret()) body = `<div class="ix-calcul" role="status"><span class="cl-mix" style="font-size:26px"></span>${tr('Calcul en cours…')}</div>`;
  else if (idxTab === 'vintage') {
    // 12/12/2026 (demande de Jérémie) : courbe de l'indice à droite sur ordinateur, sous le chiffre sur téléphone ; un petit graphique
    // par carte ; sur ordinateur, rang, année et poids dans l'indice. Les courbes viennent des relevés du matin (indices-courbes.js).
    const nom = PKM ? 'Vintage 100' : 'Top 100', top1 = I.vint.cards.length ? idxM(I.vint.cards[0])[0] : 1;
    const ixRow = (c, i) => { const v = idxM(c)[0], part = v / I.vint.v;
      return `<a class="line ix-line" href="#/carte/${encodeURIComponent(c.key)}"><span class="ix-rk">${i + 1}</span><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}</span></span>`
        + `<span class="ix-yr">${esc(year(c.set))}</span><span class="ix-part"><span class="ix-bar"><i style="width:${Math.min(100, v / top1 * 100).toFixed(1)}%"></i></span><span>${F('{0} % de l’indice', (part * 100).toLocaleString(LOCALE, { maximumFractionDigits: 1 }))}</span></span>`
        + `<span class="ix-spark" data-i="${i}"></span><span class="px"><b class="num">${eurC(v)}</b>${pct(evolSur(c))}</span></a>`; };
    // 12/12/2026 (maquette validée) : bandeau sombre sur la nébuleuse, top 3 en éventail
    const top3 = I.vint.cards.slice(0, 3);
    body = `<div class="pad"><div class="panel ix-panel ix-sombre${PKM ? ' ix-vint' : ''}"><span class="aa-bg" aria-hidden="true"></span><div class="ix-txt"><h2 class="ix-nom">${tr(nom)}</h2><div class="num ix-val${eur(I.vint.v).length > 9 ? ' ix-long' : ''}">${eur(I.vint.v)}</div><div>${pct(I.vint.ch)} <span class="sub">${F('sur {0} jours', moversJours())}</span></div>
    <div class="small" style="line-height:1.45">${tr(PKM ? 'Les 100 cartes vintage les plus chères, additionnées.' : 'Les 100 cartes les plus chères du jeu, additionnées.')}</div></div>
    ${top3.length ? `<a class="ix-top" href="#/carte/${encodeURIComponent(top3[0].key)}"><span class="ix-fan">${[1, 0, 2].map(i => top3[i] ? `<span class="ix-f ix-f${i}">${cimg(top3[i], { big: i === 0, eager: true })}</span>` : '').join('')}</span><span class="ix-topn">1. ${esc(cardName(top3[0]))} · ${eurC(idxM(top3[0])[0])}</span></a>` : ''}<div class="ix-chart" id="ixhist"></div></div></div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">${tr('Les 100 cartes de l’indice')}</h2></div>
    <div class="list ix-list"><div class="ix-head" id="ixhead"><span class="ix-rk">#</span><span class="mid">${tr('Carte')}</span><span class="ix-yr">${tr('Année')}</span><span class="ix-part">${tr('Poids')}</span><span class="ix-spark"></span><span class="px">${tr('Cote')}</span></div>${I.vint.cards.map(ixRow).join('')}</div>`;
  } else if (idxTab === 'sets') {
    const l = I.sets.filter(x => x.ch != null).sort((a, b) => b.ch - a.ch);
    body = `${ixPodSets(l.slice(0, 3))}
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En hausse</h2></div><div class="list">${l.slice(3, 10).map((x, i) => ixSetLigne(x, i + 3)).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En baisse</h2></div><div class="list">${l.slice(-10).reverse().map(ixSetLigne).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">Les sets les plus chers</h2></div><div class="list">${I.sets.slice().sort((a, b) => b.v - a.v).slice(0, 10).map(ixSetLigne).join('')}</div>`;
  } else if (idxTab === 'dresseurs') {
    const D = pokeIdx().dr;
    body = `${ixPodPoke(D.up.slice(0, 3))}
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En hausse</h2></div><div class="list">${D.up.slice(3, 10).map((x, i) => ixPokeLigne(x, i + 3)).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En baisse</h2></div><div class="list">${D.down.slice(0, 10).map(ixPokeLigne).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">Les plus cotés</h2></div><div class="list">${D.all.slice().sort((a, b) => b.avg - a.avg).slice(0, 10).map(ixPokeLigne).join('')}</div>`;
  } else if (idxTab === 'prix') {
    body = `
    <div class="list" style="margin-top:8px">${tranchesIdx().filter(t => t.n).map(trancheRow).join('')}</div>`;
  } else {
    const P = pokeIdx();
    body = `${ixPodPoke(P.up.slice(0, 3))}
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En hausse</h2></div><div class="list">${P.up.slice(3, 10).map((x, i) => ixPokeLigne(x, i + 3)).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">En baisse</h2></div><div class="list">${P.down.slice(0, 10).map(ixPokeLigne).join('')}</div>
    <div class="sect"><h2 class="h2" style="font-family:var(--sans)">Les plus cotés</h2></div><div class="list">${P.all.slice().sort((a, b) => b.avg - a.avg).slice(0, 10).map(ixPokeLigne).join('')}</div>`;
  }
  return `<div class="top">${backBtn()}<h1 class="title">Indices de prix</h1>${IX_INFO[idxTab] ? `<button class="iconbtn" data-act="ixinfo" style="margin-left:auto" aria-label="${esc(tr('Comment c’est calculé ?'))}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg></button>` : ''}</div>
  <div class="pad" style="overflow-x:auto;scrollbar-width:none"><div class="face" role="group" aria-label="Indices" data-og-seul style="display:inline-flex;white-space:nowrap">${tabsH}</div></div>${body}

  <div class="pad" style="margin-top:14px"${idxPret() ? "" : " hidden"}><div class="note">${F('Calculé sur le guide de prix Cardmarket du {0} et nos relevés de chaque matin.', fdate(priceDate()))}</div></div>
  ${tabs('')}`;
}
