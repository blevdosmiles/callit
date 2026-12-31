/* CallIt! · La base de cartes : chargement et lecture des données (cartes, prix, évolutions, images). Petits outils de texte (esc, norm, pl). */
'use strict';

let DB = null, CARDS = [], BYKEY = new Map(), RATES = { rates: { EUR: 1 }, approx: true, date: '' };

const nameTight = s => String(s || '').replace(/[\s\-‐-]+/g, '');
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, "'").toLowerCase();
const pl = (n, one, many) => n + ' ' + (n > 1 ? many : one); // « 1 carte », « 2 cartes »
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Prix du jour : data/prix.json (cartes de la base) et data/prix_plus.json (cartes hors base, produits scellés),
   refaits chaque matin à partir du guide de prix Cardmarket (outils/releve_prix.py).
   Les prix écrits dans data/cards.json datent du jour où la base a été faite : ils ne servent plus que de secours. */
let PRIX = null, PRIX_PLUS = null, prixPlusLoading = null;
function readPrices(j) {
  if (!j || !Array.isArray(j.ids) || !j.v || !j.guide) return null;
  const pos = new Map(); j.ids.forEach((id, k) => pos.set(id, k));
  const val = (f, k) => { const col = j.v[f], x = col ? col[k] : null; return x == null ? null : x / 100; }; // centimes → euros
  return { jour: j.jour, guide: j.guide, has: id => pos.has(id), get: (id, f) => (pos.has(id) ? val(f, pos.get(id)) : null), row: (id, fields) => { const k = pos.get(id); return k === undefined ? null : fields.map(f => val(f, k)); } };
}
const loadPricesPlus = () => prixPlusLoading || (prixPlusLoading = fetch('data/prix_plus.json').then(r => r.ok ? r.json() : null).then(readPrices).then(pp => (PRIX_PLUS = pp)).catch(() => null));
/* <evol> Évolution sur 30 jours : une seule mesure pour toute l'appli (25/12/2026). La cote du jour contre notre premier relevé des
   30 derniers jours, sans les pics : ce que montre la courbe « 1 mois » de la fiche. Calculée à chaque mise en ligne
   (outils/courbes_sets.py), lue dans data/evol/<jeu>.json. Avant, l'appli comparait à la moyenne 30 jours de Cardmarket, qui ne dit pas
   ce que la carte valait il y a un mois : « +212 % » pour une carte qui n'avait pas bougé, « 0 % » pour un Dracaufeu qui avait perdu 15 %. */
let EVOL = null, EVOL_PLUS = null; // cartes du jeu affiché ; cartes Pokémon hors base (loadCmExtra)
function lireEvol(j) {
  if (!j || !Array.isArray(j.ids) || !Array.isArray(j.e)) return null;
  const de = new Map(), ids = [], doute = new Set();
  let t = 0; j.ids.forEach((x, k) => { t += x; ids.push(t); de.set(t, j.e[k] / 1000); });
  t = 0; for (const x of j.doute || []) { t += x; doute.add(ids[t]); }
  return { du: j.du, jours: Math.round((new Date(j.du) - new Date(j.depuis)) / 864e5), de, doute, sets: j.sets || {}, haut: j.haut || [], bas: j.bas || [] };
}
/* </evol> */
const chercheEvol = g => fetch('data/evol/' + g + '.json').then(r => r.ok ? r.json() : null).catch(() => null);
// Variation d'une carte (0,12 = +12 %), null quand on ne peut rien dire : moins de 1 €, relevée depuis trop peu de temps, pas de vente
// récente, ou prix TCGplayer (c.pu : nos relevés suivent Cardmarket)
function evolDe(c) {
  const E = c.x ? EVOL_PLUS : EVOL, v = E && c.cm && !c.pu ? E.de.get(c.cm) : null;
  return v == null || (PKM && (quote(c) || {}).src !== 'moy') ? null : v;
}
// Le mouvement tient à un seul relevé, le premier ou le dernier
const evolSeul = c => { const E = c.x ? EVOL_PLUS : EVOL; return !!E && E.doute.has(c.cm); };
// À confirmer : le mouvement tient à un seul relevé, ou la cote est peu sûre
const evolDoute = c => evolSeul(c) || (PKM && (quote(c) || {}).conf === 0);
// La variation seulement si elle est sûre : listes, collection, flèches
const evolSur = c => { const v = evolDe(c); return v == null || evolDoute(c) ? null : v; };
// Durée mesurée, en jours : 30, moins tant que nos relevés d'un jeu sont plus récents
const moversJours = () => (EVOL ? EVOL.jours : 30);
// Date des prix affichés : celle du relevé du jour, sinon celle de la base
const priceDate = () => (PRIX && PRIX.guide) || (DB && DB.generated) || '';

/* <colonnes> Bases au format de l'appli (data/appli/, faites à chaque mise en ligne par outils/donnees_appli.py) : les mêmes
   cartes rangées en colonnes, plus légères à télécharger (Magic : 2,2 Mo au lieu de 5,4 Mo). lireBase() refait le fichier d'origine à l'identique
   (vérifié carte par carte par outils/test_donnees_appli.js) ; un fichier d'origine passe tel quel. */
const BASE_HORS = new Set(['format', 'formatSource', 'source', 'nCartes', 'champs', 'prixCentimes', 'noms', 'cols']);
function lireBase(d) {
  if (!d || d.format !== 2 || !d.cols) return d;
  const N = d.nCartes, noms = d.noms, cols = d.cols, cents = d.prixCentimes, cards = new Array(N);
  for (let k = 0; k < N; k++) cards[k] = {};
  for (const key of d.champs) {
    const col = cols[key];
    if (key === 'n') { // noms : un numéro dans la liste des noms, par langue
      const nms = new Array(N); for (let k = 0; k < N; k++) nms[k] = cards[k].n = {};
      for (const l in col) {
        const c = col[l];
        if (Array.isArray(c)) { for (let k = 0; k < N; k++) { const v = c[k]; if (v !== null) nms[k][l] = noms[v]; } }
        else { let k = -1; const dd = c.d, vv = c.v; for (let j = 0; j < dd.length; j++) { k += dd[j]; nms[k][l] = noms[vv[j]]; } }
      }
      continue;
    }
    // Colonne clairsemée ({d: écarts, v: valeurs}) : les numéros des cartes qui ont ce champ
    let ks = null, vs = col;
    if (!Array.isArray(col)) { ks = new Array(col.d.length); let k = -1; for (let j = 0; j < col.d.length; j++) ks[j] = (k += col.d[j]); vs = col.v; }
    const M = vs.length;
    // Une boucle par champ connu, nom du champ écrit en toutes lettres : toutes les cartes gardent la même forme (plus rapide)
    switch (key) {
      case 'num': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].num = v; } break;
      case 's': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].s = v; } break;
      case 'i': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].i = v; } break;
      case 'r': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].r = v; } break;
      case 't': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].t = v; } break;
      case 'cm': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].cm = v; } break;
      case 'dex': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].dex = v; } break;
      case 'f': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].f = v; } break;
      case 'im': for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j].im = v; } break;
      case 'p': // prix en centimes → euros (même nombre que dans le fichier d'origine)
        for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) { if (cents) for (let x = 0; x < v.length; x++) { if (v[x] !== null) v[x] /= 100; } cards[ks ? ks[j] : j].p = v; } }
        break;
      default: for (let j = 0; j < M; j++) { const v = vs[j]; if (v !== null) cards[ks ? ks[j] : j][key] = v; }
    }
  }
  const db = d.formatSource != null ? { format: d.formatSource } : {};
  for (const k in d) if (!BASE_HORS.has(k)) db[k] = d[k];
  db.cards = cards;
  // Magic : adresses des images dans des fichiers à part (lireImages), les plus chères d'abord ; im vaut 1 d'ici là
  if (Array.isArray(db.images) && db.images.length) db.imAttente = true;
  return db;
}
// Adresses des images d'une partie des cartes (Magic), lues après le premier affichage. Seulement celles faites avec cette
// base (même date, même nombre de cartes ; le nom du fichier change avec son contenu) : une image ne doit jamais être
// celle d'une autre carte. k : écarts entre les numéros des cartes, v : leurs identifiants d'image.
function lireImages(db, j) {
  if (!j || j.format !== 2 || !db.imAttente || j.nCartes !== db.cards.length || j.generated !== db.generated || !Array.isArray(j.k) || !Array.isArray(j.v) || j.k.length !== j.v.length) return false;
  const cards = db.cards, pref = j.prefixe, dk = j.k, vs = j.v;
  for (let x = 0, k = -1; x < dk.length; x++) {
    k += dk[x]; const c = cards[k], v = vs[x];
    if (c && c.im === 1 && typeof v === 'string') c.im = pref ? v[0] + '/' + v[1] + '/' + v : v;
  }
  return true;
}
/* </colonnes> */

/* ---------- Chargement d'un jeu et changement de jeu sans recharger la page ----------
   Chaque jeu ouvert garde ses cartes en mémoire (GAME_MEM) : y revenir est immédiat. Un nouveau jeu se télécharge et se
   prépare pendant que l'écran reste affiché ; on bascule seulement quand tout est prêt (setGame). */
const GAME_MEM = new Map(); // jeu → { g, db, fichier, cards, bykey, prix, dup, extraN, extra, hayAt, cache, imagesP }
const GAME_MEM_MAX = 2;     // le jeu affiché et le précédent (3 jeux dont Magic : plus de 150 Mo, trop pour un petit téléphone)
// Applis des stores : elles lisent le format de l'appli à partir de la version 2 de natif.js (sinon les fichiers d'origine)
const NATIF = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
// Applis des stores : la page tourne sur l'appareil, mais img/, salle3d/… ne sont pas livrés avec l'appli (trop lourds) :
// une image du site doit donc être demandée au site (07/12/2026, photos des Sorties cassées dans l'appli Android)
const surSite = u => NATIF && typeof u === 'string' && u && !/^(https?:|data:|blob:|\/\/)/.test(u) ? 'https://callitcards.com/' + u.replace(/^\.?\//, '') : u;
const APPLI_OK = !NATIF || !!(window.CallItNatif && window.CallItNatif.donnees >= 2);
const getJson = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
// La base d'un jeu : au format de l'appli si le site l'a (même règle que demarrage.js), sinon le fichier d'origine
function chargerBase(g) {
  const f = GAMES[g].file, a = APPLI_OK && g !== 'sport' ? 'data/appli/' + g + '.json' : null;
  const orig = () => getJson(f).then(d => ({ d, fichier: f }));
  return a ? getJson(a).then(d => ({ d, fichier: a }), orig) : orig();
}
/* Clé → carte. Une carte « hors base » (clé cm:numéro Cardmarket) a pu entrer dans la base depuis : collections et envies la retrouvent sous
   son ancienne clé, lue ici dans parCm (numéro → carte) au lieu d'écrire 40 000 clés de plus à chaque ouverture (29/12/2026). */
class Cles extends Map {
  get(k) { const c = super.get(k); return c === undefined && this.parCm && typeof k === 'string' && k.startsWith('cm:') ? this.parCm.get(+k.slice(3)) : c; }
  has(k) { return this.get(k) !== undefined; }
}
let ratesTried = false, ratesLive = false, prixLu = null; // prixLu : dernier relevé des prix lu (data/prix.json), repris si Pokémon revient
async function fetchGame(g) {
  if (GAME_MEM.has(g)) { const b = GAME_MEM.get(g); GAME_MEM.delete(g); GAME_MEM.set(g, b); return b; }
  const pkm = g === 'pkm';
  // Téléchargements déjà lancés par demarrage.js dès le début du chargement de la page (même jeu) : on les reprend, une seule
  // fois (les cartes sont complétées sur place)
  const P = window.CALLIT_PRE, pre = P && P.game === g && P.cards ? P : null;
  const base = pre ? pre.cards.then(d => ({ d, fichier: pre.lu || GAMES[g].file })) : chargerBase(g);
  if (pre) pre.cards = null;
  // Évolutions sur 30 jours (30 à 65 Ko) : en même temps que les cartes ; en retard, elles sont appliquées dès qu'elles arrivent
  const evolP = g === 'sport' ? null : (pre && P.evol) || chercheEvol(g);
  const [lu, rates, prix] = await Promise.all([
    base,
    ratesTried ? null : ((P && P.rates) || getJson('data/rates.json').catch(() => null)),
    pkm ? (prixLu || (P && P.prix) || fetch('data/prix.json').then(r => r.ok ? r.json() : null).catch(() => null)) : null
  ]);
  const evol = evolP && await Promise.race([evolP, new Promise(ok => setTimeout(ok, 600, 'attend'))]);
  if (rates && RATES.approx) RATES = rates;
  ratesTried = true;
  let db = lireBase(lu.d);
  if (!db || !Array.isArray(db.cards) || !Array.isArray(db.sets)) throw new Error('cartes illisibles');
  // Base au format de l'appli sans les prix que data/prix.json donne de toute façon (outils/donnees_appli.py, 29/12/2026) : si le relevé du
  // jour n'est pas lisible, les cartes viennent du fichier d'origine, qui a ses prix de secours
  const pj = pkm ? readPrices(prix) : null;
  const prixBons = pj && pj.guide.slice(0, 19) >= String(db.generated || '').slice(0, 19); // jamais un relevé plus vieux que la base
  if (db.prixAPart && !prixBons) db = await getJson(GAMES[g].file).then(lireBase).catch(() => db);
  // Applis des stores : les images des autres jeux (img/) sont sur le site, pas dans l'appli
  if (NATIF && typeof db.imageBase === 'string' && !/^https?:/.test(db.imageBase)) db.imageBase = 'https://callitcards.com/' + db.imageBase;
  const b = { g, db, fichier: lu.fichier, cards: null, bykey: new Cles(), prix: null, dup: new Set(), extraN: 0, extra: false, hayAt: 0, cache: null, imagesP: null, evol: evol === 'attend' ? null : lireEvol(evol), evolPlus: null };
  if (evol === 'attend') evolP.then(j => evolArrive(b, lireEvol(j)));
  if (pkm && prix) prixLu = prix;
  if (prixBons) {
    b.prix = pj;
    for (const c of db.cards) { const p = c.cm ? pj.row(c.cm, db.priceFields) : null; if (p) c.p = p; }
  }
  if (!pkm) { // autres jeux : traités comme des cartes « occidentales », clé préfixée par le jeu
    db.species = {}; db.priceFields = db.priceFields.map(f => f === 'trendFoil' ? 'trendHolo' : f);
    for (const s of db.sets) { s.game = s.reg; s.reg = 'en'; }
  }
  // Le nom d'espèce de la base est le plus fréquent sur les cartes : « Koraidon-ex », « Mandrillon et Engloutyran GX »… On garde le Pokémon seul
  if (pkm) for (const d in db.species) db.species[d] = ESP_FR[d] || espNet(db.species[d]);
  const regLangs = { en: ['en', 'fr', 'de', 'es', 'it', 'pt'], ja: ['ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id'] };
  // Les cartes de la base sont complétées sur place (sans copie : 40 000 objets de moins à fabriquer au démarrage).
  // Le texte de recherche (hay) n'est pas fait ici : ensureHay() le prépare après le premier affichage.
  const cards = db.cards;
  const debuts = db.sets.map(x => (pkm ? x.reg : g) + ':' + x.id + ':'); // début de clé, par set
  const langsDe = new Map(); // mêmes langues = même liste, partagée (jamais modifiée)
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], set = db.sets[c.s];
    c.idx = i; c.set = set;
    if (c.lg) { // tirage d'une seule langue (Magic) ; phyrexian et quenya : le nom de la base n'est lisible qu'avec leur propre écriture
      if (c.lg === 'ph' || c.lg === 'qya') delete c.n[c.lg];
      c.lg = LANG_MTG[c.lg] || c.lg;
    }
    if (pkm) {
      const rl = regLangs[set.reg]; let m = set.reg === 'ja' ? 64 : 0;
      for (let x = 0; x < rl.length; x++) if (c.n[rl[x]]) m |= 1 << x;
      c.langs = langsDe.get(m); if (!c.langs) langsDe.set(m, c.langs = rl.filter(l => c.n[l]));
    } else c.langs = (c.lg ? [c.lg] : Object.keys(c.n).filter(l => LANG[l]));
    c.hay = null;
    c.key = debuts[c.s] + c.num;
    if (pkm && set.reg === 'en' && NUM_LETTRES[set.id]) numLettres(c, NUM_LETTRES[set.id]);
    const num = c.imp || c.num;
    c.numN = /^[1-9]\d*$/.test(num) ? num : String(num).replace(/\/.*/, '').replace(/^0+(?=\d)/, '').toLowerCase();
    b.bykey.set(c.key, c);
  }
  b.cards = cards.slice(); // les cartes hors base (loadCmExtra) s'ajoutent à cette liste, pas à la base
  if (pkm) {
    const vus = b.bykey.parCm = new Map();
    for (const c of cards) if (c.cm) { if (vus.has(c.cm)) b.dup.add(c.cm); else vus.set(c.cm, c); }
  }
  GAME_MEM.set(g, b);
  while (GAME_MEM.size > GAME_MEM_MAX) { const old = [...GAME_MEM.keys()].find(k => k !== g && k !== GAME); if (!old) break; GAME_MEM.delete(old); }
  return b;
}
/* Numéros à lettres, tels qu'imprimés (Jérémie, 26/12/2026 : l'Alakazam H1/H32 de Skyridge s'affichait « H01/144 »). Les cartes à part
   d'un set ont leur propre total (« H1/H32 », « RC5/RC25 », « TG01/TG30 ») ; les promos, SH, SL, AR et RT n'en ont pas (« SWSH148 »).
   Relevé sur les images officielles. set → { lettres : total ('' : aucun) }. c.num ne change pas : il sert aux clés et aux images. */
const NUM_LETTRES = { ecard2: { H: 32 }, ecard3: { H: 32 }, bw11: { RC: 25 }, g1: { RC: 32 }, sma: { SV: 94 }, 'swsh4.5sv': { SV: 122 }, swsh9tg: { TG: 30 }, swsh10tg: { TG: 30 }, swsh11tg: { TG: 30 }, swsh12tg: { TG: 30 }, 'swsh12.5gg': { GG: 70 },
  dp7: { SH: '' }, pl1: { SH: '' }, pl2: { RT: '' }, pl3: { SH: '', AR: '' }, pl4: { SH: '', AR: '' }, col1: { SL: '' }, dpp: { DP: '' }, hgssp: { HGSS: '' }, bwp: { BW: '' }, xyp: { XY: '' }, smp: { SM: '' }, swshp: { SWSH: '' } };
function numLettres(c, t) {
  const m = /^([A-Z]+)(\d+[a-z]?)$/.exec(c.num); if (!m || t[m[1]] === undefined) return;
  c.imp = m[1] + (m[1] === 'H' ? m[2].replace(/^0+/, '') : m[2]) + (t[m[1]] ? '/' + m[1] + t[m[1]] : ''); // « H01 » dans la base, « H1 » sur la carte
}
// Évolutions arrivées après les cartes, ou refaites ce matin : appliquées sans recharger
function evolArrive(b, e, plus) {
  if (!e) return;
  b[plus ? 'evolPlus' : 'evol'] = e;
  for (const c of b.cards) c._ix = undefined;
  if (b !== GAME_MEM.get(GAME) || DB !== b.db) { b.cache = null; return; }
  EVOL = b.evol; EVOL_PLUS = b.evolPlus;
  if (!plus) { moversCache = null; IDX = null; PIDX = null; PETAT = null; TIDX = null; tranchesAt = 0; SIDX = new Map(); }
  const refait = () => render(true);
  if (window.CallItOnglets) CallItOnglets.apres(refait); else refait();
}
// Rend un jeu actif : ses cartes deviennent celles de l'appli, et tout ce qui avait été calculé pour l'ancien jeu est oublié
function setGame(b) {
  const prev = GAME, old = GAME_MEM.get(prev);
  // Ce qui a été calculé pour le jeu qu'on quitte (accueil, illustrateurs, indices…) est rangé avec lui : y revenir est immédiat
  if (old && old !== b && DB === old.db) { old.hayAt = hayAt; old.cache = { artistsCache, moversCache, META, NAME_IDX, NUM_IDX, SET_TOP, SEAL_SETS, artistsIdx, IDX, setSizes, SETC, SIDX }; }
  GAME = b.g; PKM = GAME === 'pkm'; GI = GAMES[GAME]; SPORT_ON = GAME === 'sport'; noteJeu();
  DB = b.db; CARDS = b.cards; BYKEY = b.bykey; PRIX = b.prix; EVOL = b.evol; EVOL_PLUS = b.evolPlus; DUP_CM = b.dup; cmExtraN = b.extraN; hayAt = b.hayAt;
  const k = b.cache || {}; b.cache = null;
  artistsCache = k.artistsCache || null; moversCache = k.moversCache || null; META = k.META || null; metaLoading = false;
  NAME_IDX = k.NAME_IDX || null; NUM_IDX = k.NUM_IDX || null; SET_TOP = k.SET_TOP || null; SEAL_SETS = k.SEAL_SETS || null;
  artistsIdx = k.artistsIdx || null; IDX = k.IDX || null; setSizes = k.setSizes || null; SETC = k.SETC || new Map(); SIDX = k.SIDX || new Map();
  SET_OPEN = null; HPTS = null; cmCond = null; scanState = null; scanFile = null; shown = 60; showHidden = false; lastQueryKey = '';
  if (PKM) { migrateKeys(); }
  if (prev !== GAME) window.dispatchEvent(new CustomEvent('callit:jeu', { detail: { from: prev, to: GAME } }));
  // Si les taux livrés sont approximatifs, on essaie ceux du jour (BCE via frankfurter.app)
  if (RATES.approx && !ratesLive) {
    ratesLive = true;
    fetch('https://api.frankfurter.app/latest?from=EUR').then(r => r.json()).then(j => {
      if (j && j.rates) { RATES = { date: j.date, approx: false, source: 'Banque centrale européenne', rates: Object.assign({ EUR: 1 }, j.rates) }; render(); }
    }).catch(() => {});
  }
}
// Magic : les adresses des images arrivent après le premier affichage (fichiers à part, la moitié du poids de la base) :
// d'abord celles des cartes les plus chères (petit fichier, presque toutes celles de l'accueil), puis les autres.
// D'ici là les cartes montrent une image vide avec leur nom ; elles sont remplies dès que leur fichier est là.
function chargerImages(b) {
  const db = b && b.db;
  if (!db || !db.imAttente || b.imagesP) return b && b.imagesP;
  b.imagesP = (async () => {
    for (const f of db.images) {
      if ((b.imagesLus || (b.imagesLus = new Set())).has(f)) continue;
      if (!lireImages(db, await getJson(f))) throw new Error('images');
      b.imagesLus.add(f); garder([f]);
      if (db === DB) majImages();
    }
    db.imAttente = false;
  })().catch(() => { b.imagesP = null; }); // réessayé au prochain retour du réseau ou au prochain changement de jeu
  return b.imagesP;
}
window.addEventListener('online', () => { const b = GAME_MEM.get(GAME); if (b && b.db.imAttente) chargerImages(b); });
// Pour les usages qui ont besoin de la vraie image (dessin, comparaison par l'IA, mesure du centrage)
const imagesPretes = () => { const b = GAME_MEM.get(GAME); return (b && chargerImages(b)) || Promise.resolve(); };
function majImages() {
  for (const img of document.querySelectorAll('img[data-key]')) {
    if (img.getAttribute('src') !== IMG_VIDE) continue;
    const c = BYKEY.get(img.dataset.key); if (c && c.im !== 1) img.src = imgUrl(c, img.dataset.lang, img.dataset.q);
  }
  if (app.dataset.r === '') keepHome();
}
// Fichiers à garder sur l'appareil (service worker) : la prochaine ouverture n'attend plus le réseau, même sans réseau
function garder(fichiers) {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (sw && fichiers.length) sw.postMessage({ type: 'callit-garder', fichiers });
}

// Un exemplaire ou une envie notés quand la carte était « hors base » (clé cm:numéro) : dès que la carte est dans la base,
// on leur donne sa vraie clé. Sans cela, la carte ne s'affiche pas comme possédée sur sa fiche.
// L'ancienne clé reste notée (was) : si le lien entre la carte et son produit Cardmarket est corrigé un jour, on saura d'où elle venait.
function migrateKeys() {
  const fix = list => { let n = 0; for (const it of list) { const c = it && /^cm:/.test(it.key || '') ? BYKEY.get(it.key) : null; if (c && c.key !== it.key) { it.was = it.key; it.key = c.key; n++; } } return n; };
  if (fix(collection)) saveCol();
  if (fix(wish.items)) saveWish();
}

/* Cartes vendues sur Cardmarket mais absentes de TCGdex (data/cm_extra.json) : nom, cote et lien direct ; image CardCorpus du
   même produit Cardmarket quand elle existe (data/cm_extra_images.json, outils/verifier_images.py) */
let cmExtraN = 0;
function loadCmExtra(b) {
  if (!b || b.extra) return; b.extra = true;
  Promise.all([fetch('data/cm_extra.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null), loadPricesPlus(),
    fetch('data/cm_extra_images.json').then(r => r.ok ? r.json() : null).catch(() => null), chercheEvol('pkm_plus')]).then(async ([j, pp, xi, ev]) => {
    if (!j || !j.items) { b.extra = false; return; }
    b.evolPlus = lireEvol(ev); if (GAME_MEM.get(GAME) === b) EVOL_PLUS = b.evolPlus;
    const DB = b.db, CARDS = b.cards, BYKEY = b.bykey; // les cartes du jeu Pokémon, même si on a changé de jeu entre-temps
    const sets = new Map(), prets = [], vus = new Set();
    const setOf = e => { if (!sets.has(e)) sets.set(e, { id: 'cm' + e, reg: 'en', x: true, name: { en: (j.exps && j.exps[e]) || 'Promos et autres (Cardmarket)' }, date: '', count: 0 }); return sets.get(e); };
    let t0 = performance.now();
    for (const [id, name, att, e, low, trend, avg30, avg7, avg1] of j.items) {
      if (BYKEY.has('cm:' + id) || vus.has(id)) continue; // déjà dans la base : pas de doublon tant que la liste hors base n'est pas refaite
      vus.add(id);
      // Préparées par tranches de 12 ms, puis ajoutées toutes ensemble (24/12/2026) : d'un coup, un téléphone lent restait figé 0,7 s, juste après l'ouverture
      if (performance.now() - t0 > 12) { await souffler(); t0 = performance.now(); }
      const set = setOf(e); const vals = { low, trend, avg30, avg7, avg1, trendHolo: 0 };
      if (pp && pp.has(id)) for (const f of ['low', 'trend', 'avg30', 'avg7', 'avg1', 'trendHolo']) vals[f] = pp.get(id, f); // prix du jour
      const c = { n: { en: name }, att, num: '', s: 0, cm: id, x: true, p: DB.priceFields.map(f => vals[f] || 0), idx: -1, set, langs: [],
        hay: norm(name + ' | ' + (NAME_ALIAS[name] || '') + ' | ' + set.name.en + ' | ' + att + ' | ' + nameTight(name) + ' | ' + name.replace(/^M(?=[A-Z][a-z])/, 'M ')), key: 'cm:' + id, numN: '' };
      if (xi && xi.cc && xi.cc[id]) c.cc = xi.cc[id];
      prets.push(c);
    }
    const rang = new Map(); for (const st of sets.values()) rang.set(st, DB.sets.push(st) - 1);
    for (const c of prets) { c.s = rang.get(c.set); CARDS.push(c); BYKEY.set(c.key, c); }
    b.extraN += prets.length;
    // Nom anglais Cardmarket des dresseurs japonais (scan : même carte dans un set japonais sans image, voir scanSoeurs)
    // Leur texte de recherche, déjà prêt sans ce nom, est à refaire : « dracaufeu » oubliait « Dracaufeu et Roussil GX » (31/12/2026)
    if (j.noms_en) for (const c of b.db.cards) { const ne = c.cm && !c.n.en && j.noms_en[c.cm]; if (ne) { c.nEn = ne; c.hay = null; c.hayL = 0; } }
    b.hayAt = 0; if (GAME_MEM.get(GAME) === b) hayAt = 0;
    b.cache = null; // listes calculées sans ces cartes : à refaire
    // render(true) : la recherche en cours de frappe garde son champ
    if (GAME_MEM.get(GAME) === b) { cmExtraN = b.extraN; SET_TOP = null; setSizes = null; NAME_IDX = null; NUM_IDX = null; if (window.CallItOnglets) CallItOnglets.apres(() => render(true)); else render(true);
      prepareHay(); fzWarm(); } // sans cela, la première recherche préparait d'un coup ces 36 000 cartes : écran figé plus d'une seconde (24/12/2026)
  }).catch(() => { b.extra = false; });
}
