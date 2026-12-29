/* CallIt! · Idées validées le 26/11/2026 pour que l'appli rapporte un peu, sans rien cacher à l'utilisateur :
   1. « Tes préférés » : l'utilisateur choisit ses Pokémon (ou couleurs, archétypes, personnages selon le jeu).
      L'appli lui montre d'abord leurs cartes, et les enchères eBay qui finissent bientôt pour eux (lien partenaire).
      Les préférés restent sur l'appareil. Ils ne sont jamais vendus.
   2. « Prendre soin de tes cartes » (Protéger, Classer, Embellir) : des accessoires adaptés à SA collection.
   3. La jauge d'assurance : à partir de 1 500 € de collection, « ta collection est couverte à X % ».
   Règles de Jérémie : tout montrer, partenaire ou non ; l'ordre ne dépend jamais de la commission ;
   chaque lien partenaire est signalé ; tout marche pour tous les jeux.
   Fichier séparé de app.js : il réutilise ses fonctions et lui fournit des morceaux de page par window.CallItRevenus. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  /* ---------- Liens vers les boutiques ----------
     Amazon : identifiants partenaires par pays dans SHOP_TAG (lien partenaire signalé). Sans identifiant pour le pays, le lien
     reste normal et signalé « lien externe ». Plus aucun lien Etsy (14/12/2026, Jérémie) : aucun partenariat Etsy. */
  const AMAZON = { FR: 'fr', MC: 'fr', LU: 'fr', BE: 'fr', IT: 'it', DE: 'de', AT: 'de', CH: 'de', ES: 'es', PT: 'es', NL: 'nl',
    GB: 'co.uk', IE: 'co.uk', MT: 'co.uk', CY: 'co.uk', IS: 'co.uk', PL: 'pl', SE: 'se', US: 'com', CA: 'ca', JP: 'co.jp', AU: 'com.au' };
  // Identifiants Amazon Partenaires, créés le 26/11/2026 (un programme par pays ; la Belgique n'en a pas : amazon.fr)
  const SHOP_TAG = { amazon: { it: 'callitcards-21', fr: 'callitcards0b-21', de: 'callitcards04-21', es: 'callitcards06-21',
    'co.uk': 'callitcards0c-21', nl: 'callitcards0f-21', pl: 'callitcards03-21', se: 'callitcard076-21',
    com: 'callitcards-20' } };  // com : États-Unis, créé le 29/11/2026
  // Amazon renvoie le visiteur vers l'Amazon du pays où il SE TROUVE (lien amazon.fr ouvert en Italie → amazon.it, fiche et
  // identifiant perdus ; vu le 04/12/2026) : le fuseau horaire passe avant le pays choisi dans les réglages.
  const TZ_AMZ = { 'Europe/Paris': 'FR', 'Europe/Monaco': 'MC', 'Europe/Luxembourg': 'LU', 'Europe/Brussels': 'BE', 'Europe/Rome': 'IT',
    'Europe/Berlin': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Madrid': 'ES', 'Europe/Lisbon': 'PT', 'Europe/Amsterdam': 'NL',
    'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Malta': 'MT', 'Europe/Warsaw': 'PL', 'Europe/Stockholm': 'SE' };
  function paysAmazon() {
    try { const z = TZ_AMZ[Intl.DateTimeFormat().resolvedOptions().timeZone]; if (z) return z; } catch (e) { /* rien */ }
    return S.country;
  }
  function shopLink(store, q) {
    if (store === 'amazon') {
      const d = AMAZON[paysAmazon()] || 'de', tag = SHOP_TAG.amazon[d];
      return { url: `https://www.amazon.${d}/s?k=${encodeURIComponent(q)}${tag ? '&tag=' + encodeURIComponent(tag) : ''}`, partner: !!tag, name: 'Amazon' };
    }
    return null;
  }
  const out = (l, label, cls = 'btn small') => `<a class="${cls}" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${label}</a>`;

  /* ---------- 1. Tes préférés ---------- */
  // Un préféré : { t: 'dex' (Pokémon), 'type' (couleur Magic) ou 'q' (nom ou morceau de nom), v, l (nom affiché) }
  let favs = load('favs', {});
  const myFavs = () => (Array.isArray(favs[GAME]) ? favs[GAME] : []);
  const saveFavs = () => save('favs', favs);
  const favId = f => f.t + ':' + norm(String(f.v));
  const isFav = f => myFavs().some(x => favId(x) === favId(f));

  const POKE_TOP = [6, 94, 54, 25, 133, 150, 249, 384, 197, 151, 448, 149, 130, 143, 359, 196, 445, 1, 7, 4, 248];
  const COLORS_EN = { Rouge: 'red', Blanc: 'white', Bleu: 'blue', Vert: 'green', Noir: 'black', Multicolore: 'multicolor' };
  // Magic : on parle d'univers (les sets tirés d'une licence ou d'un monde), pas de couleurs ni de commandants
  // [morceau du nom des sets, nom affiché, recherche eBay]
  // Magic : d'abord ce qu'il collectionne, puis les univers, sets ou cartes de cette famille
  // u = sets dont le nom contient v (e = recherche eBay), q = cartes dont le nom commence par v
  const U = (v, l, e) => ({ t: 'u', v, l: l || v, e: e || v }), Q = v => ({ t: 'q', v, l: v });
  const MTG_CAT = [
    ['ub', 'Les collaborations (Universes Beyond)', [U('Final Fantasy'), U('Middle-earth', 'Le Seigneur des Anneaux', 'Lord of the Rings'), U('Star Trek'), U('Marvel'), U('Doctor Who'), U('Fallout'),
      U('Avatar', 'Avatar', 'Avatar Last Airbender'), U('Warhammer', 'Warhammer 40,000', 'Warhammer 40k'), U('Assassin', 'Assassin’s Creed', 'Assassins Creed')]],
    ['mondes', 'Les mondes de Magic', ['Innistrad', 'Ravnica', 'Kamigawa', 'Dominaria', 'Zendikar', 'Theros', 'Eldraine', 'Ixalan', 'Phyrexia', 'Duskmourn', 'Bloomburrow'].map(x => U(x))],
    ['anciennes', 'Les cartes anciennes (Reserved List)', [U('Limited Edition Alpha', 'Alpha', 'Alpha'), U('Limited Edition Beta', 'Beta', 'Beta'), U('Unlimited Edition', 'Unlimited', 'Unlimited'),
      U('Arabian Nights'), U('Antiquities'), Q('Black Lotus'), Q('Mox'), Q('Time Walk'), Q('Ancestral Recall'), Q('Underground Sea')]],
    ['commander', 'Commander', ['Atraxa', 'The Ur-Dragon', 'Edgar Markov', 'Krenko', 'Yuriko', 'Sheoldred', 'Miirym', 'Kenrith'].map(Q)]
  ];
  const UNIV_ALL = MTG_CAT.flatMap(c => c[2]).filter(f => f.t === 'u');
  const mtgCats = () => load('mtgcat', []);
  const univSets = v => { const k = norm(v), out = new Set(); DB.sets.forEach((st, i) => { if (norm(st.name.en || '').includes(k)) out.add(i); }); return out; };
  const favLabel = f => f.t === 'type' || f.t === 'sport' || f.t === 'u' ? tr(f.l) : f.l;
  const SUGG = {
    ygo: ['Blue-Eyes', 'Dark Magician', 'Red-Eyes', 'Elemental HERO', 'Exodia', 'Sky Striker', 'Snake-Eye', 'Branded', 'Kashtira'],
    op: ['Luffy', 'Zoro', 'Nami', 'Shanks', 'Ace', 'Law', 'Yamato', 'Sanji', 'Hancock', 'Kaido'],
    lor: ['Mickey Mouse', 'Elsa', 'Stitch', 'Maleficent', 'Ariel', 'Belle', 'Simba', 'Ursula', 'Moana', 'Genie'],
    fab: ['Dorinthea', 'Prism', 'Briar', 'Kano', 'Bravo', 'Katsu', 'Rhinar', 'Fai', 'Dash', 'Iyslander'],
    rb: ['Jinx', 'Ahri', 'Yasuo', 'Lux', 'Teemo', 'Viktor', 'Miss Fortune', 'Darius', 'Volibear', 'Annie'],
    gun: ['Gundam', 'Zaku', 'Unicorn', 'Wing', 'Freedom', 'Strike', 'Exia', 'Barbatos', 'Amuro', 'Char'],
    dg: ['Agumon', 'Gabumon', 'Omnimon', 'WarGreymon', 'MetalGarurumon', 'Imperialdramon', 'Gallantmon', 'Beelzemon', 'Jesmon', 'Gammamon']
  };
  const ASK = {
    pkm: ['Tes Pokémon préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    mtg: ['Qu’est-ce que tu collectionnes ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    ygo: ['Tes archétypes préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    op: ['Tes personnages préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    lor: ['Tes personnages préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    fab: ['Tes héros préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    rb: ['Tes champions préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    gun: ['Tes Mobile Suits préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    dg: ['Tes Digimon préférés ?', 'On te montrera d’abord leurs cartes et leurs enchères.'],
    sport: ['Tes équipes et tes joueurs préférés ?', 'On te montrera d’abord leurs enchères.']
  };

  // Nom d'un Pokémon dans la langue des noms : le nom le plus fréquent parmi ses cartes (« Charizard » plutôt que « Charizard ex »)
  const pokeNames = new Map();
  function pokeName(dex) {
    if (S.nameLang === 'fr' && DB.species[dex]) return DB.species[dex];
    if (pokeNames.has(dex)) return pokeNames.get(dex);
    const n = new Map();
    for (const c of CARDS) if (String(c.dex) === String(dex)) { const x = c.n[S.nameLang] || c.n.en; if (x) n.set(x, (n.get(x) || 0) + 1); }
    const best = [...n].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
    const v = best ? best[0] : DB.species[dex] || '#' + dex;
    pokeNames.set(dex, v); return v;
  }
  // Début de mot seulement : « Ace » trouve « Portgas.D.Ace », pas « Space »
  const words = x => ' ' + norm(x).replace(/[^a-z0-9]+/g, ' ');
  const nameHas = (c, t) => Object.values(c.n).some(x => words(x).includes(t));
  function favTest(f) {
    if (f.t === 'dex') return c => String(c.dex) === String(f.v);
    if (f.t === 'type') { const i = DB.types.indexOf(f.v); return c => c.t === i; }
    if (f.t === 'u') { const ss = univSets(f.v); return c => ss.has(c.s); }
    const t = words(f.v).trimEnd(); return c => nameHas(c, t);
  }
  // Compte gardé par jeu (il parcourait toutes les cartes à chaque affichage de l'accueil, près d'une seconde sur téléphone)
  const favCounts = new WeakMap();
  const favCount = f => {
    if (GAME === 'sport') return 3;
    let m = favCounts.get(CARDS); if (!m) favCounts.set(CARDS, m = new Map());
    const k = f.t + ':' + f.v; if (m.has(k)) return m.get(k);
    const ok = favTest(f); let n = 0; for (const c of CARDS) if (ok(c) && ++n > 2) break; m.set(k, n); return n;
  };
  // Ce que l'on cherche sur eBay pour un préféré
  const favQuery = f => GAME === 'sport' ? (f.t === 'sport' ? `${SPORT_WORD[f.v] || 'sports'} card` : `${f.v} ${(SPORT_WORD[f.sp] || univ().w.replace(/ cards$/, ''))} card`) : f.t === 'type' ? `${GI.ebay} ${COLORS_EN[f.v] || f.v}` : f.t === 'u' ? `${GI.ebay} ${(UNIV_ALL.find(x => x.v === f.v) || { e: f.v }).e}` : `${f.t === 'dex' ? pokeName(f.v) : f.v} ${PKM ? '' : GI.ebay}`.trim();

  // Suggestions : d'abord ce qu'il y a dans sa collection et ses envies, puis les plus demandés
  function suggestions() {
    if (PKM) {
      const cnt = new Map();
      for (const it of collection) { const c = BYKEY.get(it.key); if (c && c.dex) cnt.set(c.dex, (cnt.get(c.dex) || 0) + (it.qty || 1)); }
      const mine = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
      return [...new Set([...mine, ...POKE_TOP])].slice(0, 14).map(d => ({ t: 'dex', v: String(d), l: pokeName(d) }));
    }
    if (GAME === 'sport') { // ses équipes et ses joueurs d'abord, puis des noms connus du sport qu'il collectionne
      const its = mineHere(), sp = univ().sport;
      const known = { foot: ['PSG', 'Real Madrid', 'Mbappé', 'Messi', 'Ronaldo', 'Yamal'], f1: ['Ferrari', 'Hamilton', 'Verstappen', 'Leclerc', 'Senna'],
        basket: ['Wembanyama', 'LeBron James', 'Jordan', 'Lakers'], tennis: ['Alcaraz', 'Sinner', 'Nadal', 'Federer'], rugby: ['Dupont', 'Toulouse'] }[sp] || [];
      return [...new Set([...top(its.map(it => it.team)), ...top(its.map(it => it.name)), ...known])].slice(0, 12).map(x => ({ t: 'q', v: x, l: x }));
    }
    const base = GAME === 'mtg' ? UNIV_ALL.filter(f => univSets(f.v).size) : [];
    return base.concat((SUGG[GAME] || []).map(x => ({ t: 'q', v: x, l: x })).filter(f => favCount(f) > 0));
  }

  // Sport : on demande d'abord ses sports, puis ses équipes, pilotes, coureurs ou joueurs (tout est facultatif)
  const SPORT_KNOWN = {
    foot: ['PSG', 'OM', 'Real Madrid', 'Barcelone', 'Mbappé', 'Messi', 'Ronaldo', 'Yamal', 'Zidane'],
    f1: ['Ferrari', 'Red Bull', 'McLaren', 'Hamilton', 'Verstappen', 'Leclerc', 'Norris', 'Senna', 'Schumacher'],
    basket: ['Wembanyama', 'LeBron James', 'Jordan', 'Curry', 'Lakers', 'Bulls'],
    tennis: ['Alcaraz', 'Sinner', 'Nadal', 'Federer', 'Djokovic'],
    rugby: ['Dupont', 'Toulouse', 'XV de France'],
    nfl: ['Mahomes', 'Brady', 'Chiefs'],
    hockey: ['McDavid', 'Gretzky', 'Crosby'],
    baseball: ['Ohtani', 'Judge', 'Dodgers'],
    moto: ['Márquez', 'Bagnaia', 'Quartararo', 'Rossi'],
    cyclisme: ['Pogačar', 'Vingegaard', 'Evenepoel', 'Alaphilippe', 'Van der Poel']
  };
  const favSports = () => myFavs().filter(f => f.t === 'sport').map(f => f.v);
  // Bouton d'un nom : la coche a toujours sa place (le bouton ne change pas de largeur) et l'ordre ne bouge pas (12/12, Jérémie)
  const fxOk = () => `<span class="fx-ok" aria-hidden="true">${icon('check', 10)}</span>`;
  const chipFx = (f, on, rev, extra = '') => `<button class="chip fx${on ? ' on' : ''}" data-rev="${rev}" data-t="${f.t}" data-v="${esc(f.v)}" data-l="${esc(f.l)}"${f.sp ? ` data-sp="${esc(f.sp)}"` : ''}${extra} aria-pressed="${on}">${fxOk()}${esc(favLabel(f))}</button>`;
  const chip = f => chipFx(f, isFav(f), 'fav');
  function sportChips() {
    const sps = favSports(), its = mineHere(), mineSp = top(its.map(it => it.sp));
    const pick = sps.length ? sps : mineSp.slice(0, 1);
    const people = [];
    for (const it of its) { if (it.team) people.push({ t: 'q', v: it.team, l: it.team, sp: it.sp }); if (it.name) people.push({ t: 'q', v: it.name, l: it.name, sp: it.sp }); }
    for (const sp of pick) for (const x of SPORT_KNOWN[sp] || []) people.push({ t: 'q', v: x, l: x, sp });
    for (const f of myFavs()) if (f.t === 'q') people.push(f);
    const seen = new Set(), list = people.filter(f => !seen.has(favId(f)) && seen.add(favId(f))).slice(0, 30);
    return `<div class="small" style="font-weight:600;margin-bottom:8px">${esc(tr('Tes sports'))}</div>
    <div class="chips wrap rv-favs">${Object.keys(SPORT_NAME).map(k => chip({ t: 'sport', v: k, l: SPORT_NAME[k] })).join('')}</div>
    <div class="small" style="font-weight:600;margin:16px 0 8px">${esc(tr('Tes équipes, pilotes, coureurs ou joueurs'))}</div>
    ${list.length ? `<div class="chips wrap rv-favs">${list.map(chip).join('')}</div>` : `<div class="small">${esc(tr('Choisis d’abord un sport, ou ajoute un nom.'))}</div>`}`;
  }

  const catChip = ([k, l], go) => { const on = mtgCats().includes(k); return `<button class="chip fx${on ? ' on' : ''}" data-rev="mtgcat" data-v="${k}"${go ? ' data-go="1"' : ''} aria-pressed="${on}">${fxOk()}${esc(tr(l))}</button>`; };
  function mtgChips() {
    const cats = mtgCats(), list = [];
    for (const f of myFavs()) list.push(f);
    for (const [k, , items] of MTG_CAT) if (cats.includes(k)) for (const f of items) if (favCount(f) > 0) list.push(f);
    const seen = new Set(), uniq = list.filter(f => !seen.has(favId(f)) && seen.add(favId(f)));
    return `<div class="chips wrap rv-favs">${MTG_CAT.map(c => catChip(c)).join('')}</div>
    <div class="small" style="font-weight:600;margin:16px 0 8px">${esc(tr('Tes univers, sets et cartes'))}</div>
    ${uniq.length ? `<div class="chips wrap rv-favs">${uniq.map(chip).join('')}</div>` : `<div class="small">${esc(tr('Choisis d’abord ce que tu collectionnes, ou ajoute un nom.'))}</div>`}`;
  }

  const FAV = { add: false, err: '' };
  function favChips() {
    if (GAME === 'sport') return sportChips() + favAddBox();
    if (GAME === 'mtg') return mtgChips() + favAddBox();
    const list = suggestions(); for (const f of myFavs()) if (!list.some(x => favId(x) === favId(f))) list.push(f);
    return `<div class="chips wrap rv-favs">${list.map(chip).join('')}
    ${FAV.add ? '' : `<button class="chip" data-rev="favadd">+ ${esc(tr('Autre'))}</button>`}</div>${favAddForm()}`;
  }
  const favAddBox = () => (FAV.add ? '' : `<div class="chips wrap" style="margin-top:8px"><button class="chip" data-rev="favadd">+ ${esc(tr('Autre'))}</button></div>`) + favAddForm();
  function favAddForm() {
    return `${FAV.add ? `<form class="row rv-add" data-rev="favform"><input id="rvq" type="search" autocomplete="off" placeholder="${esc(PKM ? tr('Nom du Pokémon') : tr('Nom ou morceau de nom'))}" aria-label="${esc(tr('Ajouter un préféré'))}"><button class="btn small" type="submit">${esc(tr('Ajouter'))}</button></form>${FAV.err ? `<div class="small" style="margin-top:6px">${esc(FAV.err)}</div>` : ''}` : ''}`;
  }

  // Les cartes de mes préférés que je n'ai pas encore : les plus récentes d'abord
  function favCards(fs, n) {
    if (GAME === 'sport') return [];
    const tests = fs.map(favTest), mine = new Set(collection.map(it => it.key));
    // 17/12/2026, Jérémie : « j'ai plein de Psykokwak », 8 variantes chinoises du même set à la suite. Désormais :
    // une seule carte par set et par préféré (la plus cotée), les cartes sorties dans ma langue d'abord, puis les autres
    // langues d'ici, l'Asie en dernier ; dans chaque groupe les plus récentes d'abord ; les préférés à tour de rôle ; le choix change chaque jour.
    const moi = S.nameLang || UI, asie = typeof ASIA !== 'undefined' ? ASIA : new Set();
    const rang = c => { const l = c.langs || []; return l.includes(moi) ? 0 : l.some(x => !asie.has(x)) ? 1 : 2; };
    const files = tests.map(t => {
      const parSet = new Map();
      for (const c of CARDS) if (t(c) && !mine.has(c.key) && hasImg(c) && !isHidden(c)) { const k = c.set.id || c.set, b = parSet.get(k); if (!b || (price(c) || 0) > (price(b) || 0)) parSet.set(k, c); }
      const l = [...parSet.values()].sort((x, y) => rang(x) - rang(y) || (y.set.date || '').localeCompare(x.set.date || '') || (price(y) || 0) - (price(x) || 0));
      // « Sinon on verrait toujours les mêmes cartes » : chaque jour, la liste des cartes d'ici avance d'un cran (les cartes d'Asie restent à la fin)
      const ici = l.filter(c => rang(c) < 2), pas = Math.max(1, Math.ceil(n / tests.length)), d = ici.length > pas ? (Math.floor(Date.now() / 864e5) * pas) % ici.length : 0;
      return [...ici.slice(d), ...ici.slice(0, d), ...l.filter(c => rang(c) === 2)];
    });
    const out = [], vu = new Set();
    for (let i = 0; out.length < n && files.some(f => i < f.length); i++) for (const f of files) { const c = f[i]; if (c && !vu.has(c.key) && out.length < n) { vu.add(c.key); out.push(c); } }
    return out;
  }
  // Enchères eBay qui finissent bientôt (tri « fin la plus proche »), pour un préféré
  const favEbay = f => ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(favQuery(f))}&LH_Auction=1&_sop=1`);
  const favEbayRows = fs => fs.slice(0, 3).map(f => { const l = favEbay(f);
    return `<a class="rv-row" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}"><span class="mid"><b>${esc(favLabel(f))}</b></span><span class="btn small">${esc(tr('Voir'))}</span></a>`; }).join('');

  /* Les vraies annonces (28/12/2026, Jérémie : « on voit pas les annonces ? ») : photo, prix et temps restant des enchères de ses préférés,
     lues par le serveur (cloudflare/ebay.js). Si eBay ne répond pas ou n'a rien, un lien par préféré, comme avant. */
  const ENCH = new Map(), ENCH_MAX = 8, ENCH_AGE = 10 * 60000;
  // Tous les noms du Pokémon : sur eBay France, une même carte est vendue sous « Psykokwak » ou « Psyduck »
  function enchQuery(f) {
    if (f.t !== 'dex' || !PKM) return favQuery(f);
    const noms = [...new Set([pokeName(f.v), ...['en', 'fr', 'de', 'it', 'es'].map(l => speciesName(f.v, l))])].filter(n => n && /^[\x20-\u024f’]+$/.test(n)).map(n => n.replace(/[(),]/g, ' ').trim());
    while (noms.length > 1 && noms.join(', ').length > 96) noms.pop();
    return noms.length > 1 ? `(${noms.join(', ')})` : noms[0] || favQuery(f);
  }
  // Chaque préféré à son tour (sinon le plus vendu prend toutes les places), puis la fin la plus proche d'abord
  function enchChoix(listes) {
    const files = listes.map(l => l.filter(e => Date.parse(e.fin) > Date.now() + 60000)), vu = new Set(), out = [];
    for (let i = 0; out.length < ENCH_MAX && files.some(l => i < l.length); i++) for (const l of files) { const e = l[i], id = e && e.url.split('?')[0]; if (e && !vu.has(id) && out.length < ENCH_MAX) { vu.add(id); out.push(e); } }
    return out.sort((a, b) => Date.parse(a.fin) - Date.parse(b.fin));
  }
  // « Nintendo Pokémon JCC Psyduck No.054 » → « Psyduck No.054 » : le nom de la carte d'abord, le titre entier au survol
  const enchTitre = t => t.replace(/^(?:(?:nintendo|cartes?|cards?|karten?|carta|carte|pok[ée]mon|jcc|tcg|gcc|the|game|lot)(?=[\s:·|-])[\s:·|-]*)+/i, '') || t;
  const enchTuile = e => { const l = ebayLink(e.url);
    return `<a class="rv-en-t" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}" title="${esc(e.titre + ebayAvisT(e.vendeur))}"><span class="rv-en-ph"><img src="${esc(e.image.replace(/\/s-l\d+\./, '/s-l300.'))}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>
      <span class="rv-en-n">${esc(enchTitre(e.titre))}</span><b class="num">${esc(prixEn(e.prix, e.devise))}</b><span class="fc-ebay-reste" data-vite="1" data-fin="${esc(e.fin)}">${esc(ebayReste(e.fin))}</span></a>`; };
  function enchCorps(fs, d) {
    if (d === undefined) return `<div class="rv-en-l" aria-hidden="true">${'<span class="rv-en-t rv-en-att"><span class="rv-en-ph"></span></span>'.repeat(ENCH_MAX)}</div>`;
    const l = d ? enchChoix(d) : [];
    return l.length ? `<div class="rv-en-l">${l.map(enchTuile).join('')}</div>` : favEbayRows(fs);
  }
  function encheres(fs) {
    fs = fs.slice(0, 6);
    const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, qs = fs.map(enchQuery), k = [GAME, m, ...qs].join('|'), g = ENCH.get(k);
    if (!g || (!g.cours && Date.now() - g.t > ENCH_AGE)) {
      const o = { cours: true, t: Date.now(), d: g && g.d }; ENCH.set(k, o);
      const p = new URLSearchParams({ m, sport: GAME === 'sport' ? '1' : '0' }); qs.forEach(q => p.append('q', q));
      fetch(SHARE_API + '/api/ebay/encheres?' + p).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
        o.cours = false; o.t = Date.now(); o.d = d && Array.isArray(d.listes) ? d.listes : null;
        const el = [...document.querySelectorAll('.rv-en')].find(x => x.dataset.k === k);
        if (el) { el.querySelector('.rv-en-c').innerHTML = enchCorps(fs, o.d); ebayCompte(); }
      });
    } else if (g.d) queueMicrotask(ebayCompte); // l'écran est posé juste après : le compte à rebours repart
    const partner = favEbay(fs[0]).partner;
    return `<div class="rv-en" data-k="${esc(k)}"><div class="rv-en-h"><b>${esc(tr('Enchères qui finissent bientôt'))}</b><span class="small">${esc(tr(partner ? 'Liens partenaires eBay' : 'Liens externes'))}</span></div><div class="rv-en-c">${enchCorps(fs, ENCH.get(k).d)}</div></div>`;
  }

  // Les mêmes enchères pour « Mes enchères » (encheres.js)
  function encheresFavs() {
    const fs = myFavs().slice(0, 6); if (!fs.length) return null;
    const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, qs = fs.map(enchQuery), p = new URLSearchParams({ m, sport: GAME === 'sport' ? '1' : '0' }); qs.forEach(q => p.append('q', q));
    return { k: [GAME, ...qs].join('|'), lire: () => fetch(SHARE_API + '/api/ebay/encheres?' + p).then(r => r.ok ? r.json() : null).catch(() => null).then(d => d && d.listes) };
  }

  // Vitrine en haut de « Tes préférés » : la carte la plus cotée du dernier nom touché (hauteur fixe, rien ne bouge en dessous)
  const VIT = { cur: null, anim: false };
  const topCards = new WeakMap();
  function favTopCard(f) {
    if (GAME === 'sport') return null;
    let m = topCards.get(CARDS); if (!m) topCards.set(CARDS, m = new Map());
    const k = favId(f); if (m.has(k)) return m.get(k);
    const ok = favTest(f); let best = null, bp = -1;
    for (const c of CARDS) if (ok(c) && hasImg(c) && !isHidden(c)) { const p = price(c) || 0; if (p > bp) { bp = p; best = c; } }
    m.set(k, best); return best;
  }
  function vitrine() {
    const fs = myFavs(), f = fs.find(x => favId(x) === VIT.cur) || fs[fs.length - 1], c = f && favTopCard(f), p = c && price(c);
    return `<div class="rv-vit">${c ? `<a class="rv-vit-carte" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c)}</a>` : `<div class="rv-vit-carte vide"></div>`}
    <div class="rv-vit-info">${f ? `<b class="rv-vit-nom">${esc(favLabel(f))}</b>${c ? `<span class="rv-vit-set">${esc(setName(c.set))}${p ? ' · ' + eurC(p) : ''}</span><span class="rv-vit-quoi">${esc(tr('Sa carte la plus cotée'))}</span>
      <a class="btn primary small rv-vit-btn" href="#/preferes?voir=${encodeURIComponent(favId(f))}">${esc(tr('Voir ses cartes'))}</a>` : ''}`
      : `<span class="rv-vit-astuce">${esc(tr(GAME === 'sport' ? 'Touche un nom pour l’ajouter.' : 'Touche un nom pour voir sa carte.'))}</span>`}</div></div>`;
  }

  function viewFavs(q) {
    const fs = myFavs(), [title] = ASK[GAME] || ASK.pkm;
    const voir = q.get('voir'), one = voir && fs.find(f => favId(f) === voir);
    if (one) { // « Voir ses cartes » : les cartes de ce nom que je n'ai pas encore
      const cards = favCards([one], 60);
      return `<div class="top">${backBtn()}<h1 class="title">${esc(favLabel(one))}</h1></div>
      ${cards.length ? `<div class="sect between"><h2 class="h2">${esc(tr('Ses cartes'))}</h2><span class="sub">${esc(tr('que tu n’as pas encore'))}</span></div><div class="grid">${cards.map(c => tile(c, { meta: setName(c.set) + (price(c) ? ' · ' + eurC(price(c)) : '') })).join('')}</div>` : `<div class="pad small">${esc(tr('Tu as déjà toutes ses cartes.'))}</div>`}
      <div style="height:20px"></div>${tabs('')}`;
    }
    const n = fs.length;
    return `<div class="top">${backBtn()}<h1 class="title">${esc(tr(title).replace(/\s*[?¿]\s*/g, ''))}</h1></div>
    <div class="pad" style="margin-top:6px">${vitrine()}<div class="rv-choix">${favChips()}</div>
    <div class="rv-bas"><a class="btn primary" href="#/">${esc(tr('Terminé'))}</a><span class="small">${n ? F(n === 1 ? '{0} choisi' : '{0} choisis', `<b>${n}</b>`) : esc(tr('Facultatif : tu peux passer.'))}</span></div>
    <div class="small" style="margin-top:10px">${esc(tr('Tes préférés restent sur cet appareil. Ils ne sont jamais vendus.'))}</div></div>
    <div style="height:20px"></div>${tabs('')}`;
  }

  // Accueil : l'invitation (une fois, « Plus tard » la referme), puis le bloc « Pour toi »
  function homeFavs() {
    const fs = myFavs();
    if (!fs.length || INV.keep === GAME) {
      if (!fs.length && load('favs-later', {})[GAME]) return '';
      const [title, sub] = ASK[GAME] || ASK.pkm;
      return `<div class="pad" style="margin-top:16px"><div class="panel stack rv-ask"><b style="font-size:var(--t-l)">${esc(tr(title)).replace(/ ([?!:])/g, '&nbsp;$1')}</b><span class="sub">${esc(tr(sub))}</span>
      <div class="chips wrap">${GAME === 'mtg' ? MTG_CAT.map(c => catChip(c, true)).join('') : (GAME === 'sport' ? Object.keys(SPORT_NAME).slice(0, 6).map(k => ({ t: 'sport', v: k, l: SPORT_NAME[k] })) : suggestions().slice(0, 6)).map(f => chipFx(f, isFav(f), 'fav', ' data-go="1"')).join('')}<a class="chip" href="#/preferes">+ ${esc(tr('Autre'))}</a></div>
      <div class="row" style="gap:8px"><a class="btn primary small" href="#/preferes">${esc(tr('Choisir'))}</a><button class="btn small" data-rev="later">${esc(tr('Plus tard'))}</button></div></div></div>`;
    }
    // Pokémon (28/12/2026, Jérémie) : ni compteurs (Ma collection et le profil les montrent) ni cartes des préférés, « on sait déjà ce qu'il collectionne » ;
    // les enchères, puis le bloc « Dans ton style » (gouts.js)
    const cards = PKM ? [] : favCards(fs, 8); // 8 au lieu de 12 : une ligne sur ordinateur, le reste de l'accueil (artiste de la semaine, Petits prix) reste à portée
    return `<div class="sect between"><h2 class="h2">${esc(tr('Pour toi'))}</h2><a class="sub" href="#/preferes">${esc(fs.map(favLabel).slice(0, 3).join(', ') + (fs.length > 3 ? '…' : ''))}</a></div>
    ${cards.length ? `<div class="hrow">${cards.map(c => tile(c, { meta: setName(c.set) + (price(c) ? ' · ' + eurC(price(c)) : '') })).join('')}</div>` : ''}
    <div class="pad"${cards.length ? ' style="margin-top:8px"' : ''}><div class="panel">${encheres(fs)}</div></div>`;
  }

  /* ---------- 2. Prendre soin de tes cartes ---------- */
  const SOIN = { tab: 'proteger' };
  // Univers de la personne : le jeu affiché et, pour le sport, le sport qu'elle collectionne le plus.
  // Tout ce qu'on propose en dépend : jamais un classeur Pokémon pour des cartes de foot.
  const SPORT_WORD = { foot: 'soccer', f1: 'formula 1', basket: 'nba basketball', tennis: 'tennis', rugby: 'rugby', nfl: 'nfl football',
    hockey: 'nhl hockey', baseball: 'baseball', moto: 'motogp', cyclisme: 'cycling', autre: 'sports' };
  const SPORT_NAME = { foot: 'Foot', f1: 'F1', basket: 'Basket', tennis: 'Tennis', rugby: 'Rugby', nfl: 'Football US', hockey: 'Hockey', baseball: 'Baseball', moto: 'Moto', cyclisme: 'Cyclisme', autre: 'Sport' };
  const isSportIt = it => typeof it.key === 'string' && it.key.startsWith('sport:');
  const mineHere = () => collection.filter(it => (GAME === 'sport' ? isSportIt(it) : BYKEY.has(it.key)));
  const top = (xs) => { const m = new Map(); for (const x of xs) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  function univ() {
    if (GAME !== 'sport') {
      const U = { pkm: ['pokemon', 'Pokémon'], mtg: ['magic the gathering', 'Magic'], ygo: ['yugioh', 'Yu-Gi-Oh!'], op: ['one piece card game', 'One Piece'], lor: ['disney lorcana', 'Lorcana'], fab: ['flesh and blood tcg', 'Flesh and Blood'], rb: ['riftbound', 'Riftbound'], gun: ['gundam card game', 'Gundam'], dg: ['digimon card game', 'Digimon'] }[GAME] || ['trading card', ''];
      return { w: U[0], label: U[1], player: !PKM || J() };
    }
    const its = mineHere(), sp = top(its.map(it => it.sp))[0] || favSports()[0] || 'foot';
    return { w: (SPORT_WORD[sp] || 'sports') + ' cards', label: tr(SPORT_NAME[sp] || 'Sport'), sport: sp, player: false,
      team: top(its.filter(it => it.sp === sp).map(it => it.team))[0] || '', thick: its.some(it => it.patch || it.auto) };
  }
  function myStats() {
    let n = 0, over20 = 0, over100 = 0, graded = 0;
    const t20 = toUser(20), t100 = toUser(100);
    for (const it of mineHere()) {
      const q = it.qty || 1; n += q;
      if (it.grader) { graded += q; continue; }
      const c = BYKEY.get(it.key);
      const u = c ? (ownValue(it, c) || {}).u : it.val > 0 ? toUser(curToEur(it.val, it.cur)) : null; // sport : la valeur notée par la personne
      if (u >= t20) over20 += q;
      if (u >= t100) over100 += q;
    }
    const sealed = GAME === 'sport' ? 0 : sealedCol.reduce((s, it) => s + (it.qty || 1), 0);
    return { n, over20, over100, graded, sealed };
  }
  // Le préféré qui sert aux objets : un Pokémon, un univers Magic, un archétype, un personnage ; pour le sport, l'équipe la plus présente
  function favName(u) { const f = myFavs().find(x => x.t !== 'type'); return f ? (f.t === 'dex' ? pokeName(f.v) : favLabel(f)) : (u && u.team) || ''; }
  function soinItems(tab, st) {
    const u = univ(), w = u.w, small = GAME === 'ygo', fav = favName(u), items = [];
    const add = (store, q, title, why) => items.push({ l: shopLink(store, q), title, why });
    const forFav = fav || u.label;
    if (tab === 'proteger') {
      add('amazon', small ? 'small size card sleeves yugioh' : GAME === 'sport' ? 'penny sleeves sports cards' : 'card sleeves 66x91', tr('Pochettes souples × 100'), st.n ? F('Pour tes {0} cartes', st.n) : tr('Pour chaque carte, même les moins chères'));
      if (!small) add('amazon', 'toploader 35pt', tr('Toploaders × 25'), st.over20 ? F('Pour tes {0} cartes à plus de {1}', st.over20, money(toUser(20), null, 0)) : tr('Pour les cartes qui ont de la valeur'));
      if (u.thick) add('amazon', 'toploader 130pt patch card', tr('Toploaders épais'), tr('Pour tes cartes patch et autographes'));
      add('amazon', small ? 'magnetic card holder 35pt yugioh' : 'magnetic card holder 35pt', tr('Étuis magnétiques'), st.over100 ? F('Pour tes {0} cartes à plus de {1}', st.over100, money(toUser(100), null, 0)) : tr('Pour tes plus belles cartes'));
      if (st.graded) add('amazon', 'graded card storage box', tr('Boîte pour cartes gradées'), F(st.graded > 1 ? 'Pour tes {0} cartes gradées' : 'Pour ta carte gradée', st.graded));
      if (st.sealed) add('amazon', w + ' booster box acrylic case', tr('Boîtier acrylique pour display'), F('Pour tes {0} produits scellés', st.sealed));
    } else if (tab === 'classer') {
      const binders = Math.max(1, Math.ceil(st.n / 360));
      // D'abord un classeur à l'image de ses préférés (s'il en a) ; les classeurs classiques en dessous
      if (fav) add('amazon', `${fav} ${w} binder`, F('Classeur illustré {0}', fav), F('Autour de {0}', fav));
      add('amazon', `${w} binder 9 pocket`, F('Classeur {0}, 9 cases', u.label), st.n > 360 ? F('Pour tes {0} cartes : {1} classeurs', st.n, binders) : tr('Pour ranger ta collection par set'));
      add('amazon', `${GAME === 'sport' ? 'sports' : w} card storage box 1000`, tr('Boîte de rangement 1 000 cartes'), tr('Pour les doubles et les cartes communes'));
      if (u.player) {
        add('amazon', `deck box ${w}`, tr('Deck box'), tr('Pour emporter ton deck'));
        add('amazon', `playmat ${w}`, tr('Tapis de jeu'), tr('Pour jouer sans abîmer tes cartes'));
      }
    } else if (tab === 'embellir') {
      add('amazon', `${w} card frame UV`, tr('Cadre anti-UV'), F('Pour une carte de {0}', forFav));
      if (st.graded) add('amazon', `${w} graded card wall display`, tr('Support mural pour cartes gradées'), F(st.graded > 1 ? 'Pour tes {0} cartes gradées' : 'Pour ta carte gradée', st.graded));
      add('amazon', `${w} card display stand`, tr('Présentoir de bureau'), tr('Pour la carte du moment'));
      if (st.sealed) add('amazon', `${w} booster box display case LED`, tr('Vitrine éclairée'), F('Pour tes {0} produits scellés', st.sealed));
    } else { // Coups de cœur : des objets à l'image de ce qu'on collectionne (Amazon, liens partenaires ; plus d'Etsy depuis le 14/12/2026, pas de partenariat)
      const who = fav ? `${fav} ${GAME === 'sport' ? w : u.w}` : w;
      if (GAME === 'sport') {
        add('amazon', `${who} display frame`, F('Cadre {0}', forFav), tr('Pour tes plus belles cartes'));
        add('amazon', `${w} card display case`, tr('Vitrine personnalisée'), F('À tes couleurs : {0}', forFav));
        add('amazon', `${w} graded slab stand`, tr('Support pour carte gradée'), F('Pour ta plus belle carte de {0}', u.label));
      } else {
        add('amazon', `${who} card frame`, F('Cadre illustré {0}', forFav), tr('Pour ta plus belle carte'));
        add('amazon', `${who} card sleeves`, F('Pochettes illustrées {0}', forFav), tr('Pour tes plus belles cartes'));
        add('amazon', `${who} playmat`, F('Tapis illustré {0}', forFav), tr(u.player ? 'Pour jouer' : 'Pour poser tes cartes'));
        if (u.player) add('amazon', `${who} deck box`, tr('Deck box'), tr('Pour emporter ton deck'));
        if (PKM && fav) add('amazon', 'funko pop ' + fav, F('Figurine {0}', fav), tr('Pour ton étagère'));
      }
    }
    return items;
  }
  function viewSoin() {
    const st = myStats(), tab = SOIN.tab, items = soinItems(tab, st);
    const tabs_ = [['proteger', 'Protéger', 'shield'], ['classer', 'Classer', 'coll'], ['embellir', 'Embellir', 'frame'], ['coeur', 'Coups de cœur', 'heart']];
    const anyP = items.some(x => x.l.partner);
    return `<div class="top">${backBtn()}<h1 class="title">${esc(tr('Prendre soin'))}</h1></div>
    <div class="pad rv-tabs" role="tablist">${tabs_.map(([k, l, ic]) => `<button class="rv-tab${tab === k ? ' on' : ''}" role="tab" aria-selected="${tab === k}" data-rev="soin" data-v="${k}"><span class="rv-ic rv-ic-${k}">${icon(ic, 16)}</span>${esc(tr(l))}</button>`).join('')}</div>
    <div class="pad" style="margin-top:14px"><div class="panel rv-list"><div class="between rv-head"><b>${esc(st.n ? F('Pour tes {0} cartes', st.n) : tr('Pour tes cartes'))}</b><span class="rv-tag">${esc(anyP ? tr('Liens partenaires') : tr('Liens externes'))}</span></div>
    ${items.map(x => `<a class="rv-row" href="${esc(x.l.url)}" target="_blank" rel="noopener${x.l.partner ? ' sponsored' : ''}"><span class="mid"><b>${esc(x.title)}</b><span class="small">${esc(x.why)} · ${esc(x.l.name)}</span></span><span class="btn small">${esc(tr('Voir'))}</span></a>`).join('')}</div>
    <div class="small" style="margin-top:8px">${esc(anyP ? tr('Liens partenaires : CallIt! touche une petite commission si tu achètes, sans frais pour toi.') + ' ' + tr('Ça nous aide à garder un maximum de fonctionnalités gratuites.') : tr('Liens externes, sans commission.'))}</div>
    ${items.some(x => x.l.partner && x.l.name === 'Amazon') ? `<div class="small" style="margin-top:6px">${esc(tr('En tant que Partenaire Amazon, CallIt! réalise un bénéfice sur les achats remplissant les conditions requises.'))}</div>` : ''}
    ${tab === 'embellir' ? `<div class="note" style="margin-top:12px">${esc(tr('Évite le soleil direct : les couleurs passent.'))}</div>` : ''}
    ${tab === 'coeur' && !myFavs().length && GAME !== 'sport' ? `<div class="small" style="margin-top:10px"><a href="#/preferes">${esc(tr('Choisis tes préférés'))}</a> ${esc(tr('pour des objets à leur image.'))}</div>` : ''}</div>
    <div style="height:20px"></div>${tabs('collection')}`;
  }
  /* ---------- Objets à l'image de la carte (onglet « Objets » de la fiche, 29/11/2026) ----------
     Demande de Jérémie : seulement quand des objets à l'image du Pokémon existent vraiment, rien de générique,
     pour que l'appli ne ressemble pas à un site de vente. Liste tenue à la main (gammes officielles connues :
     classeurs et tapis Ultra PRO, pochettes Pokémon Center, figurines Funko) ; CallIt! ne lit rien sur Amazon.
     Lettres : c = classeur, p = pochettes, t = tapis de jeu, f = figurine. Le nom anglais sert aux recherches. */
  const OBJETS = {
    1: ['Bulbasaur', 'f'], 4: ['Charmander', 'f'], 6: ['Charizard', 'cptf'], 7: ['Squirtle', 'f'], 25: ['Pikachu', 'cptf'],
    39: ['Jigglypuff', 'f'], 54: ['Psyduck', 'f'], 94: ['Gengar', 'cptf'], 131: ['Lapras', 'f'], 133: ['Eevee', 'cptf'],
    134: ['Vaporeon', 'f'], 135: ['Jolteon', 'f'], 136: ['Flareon', 'f'], 143: ['Snorlax', 'cptf'], 149: ['Dragonite', 'f'],
    150: ['Mewtwo', 'cptf'], 151: ['Mew', 'cptf'], 196: ['Espeon', 'pf'], 197: ['Umbreon', 'cptf'], 249: ['Lugia', 'ptf'],
    282: ['Gardevoir', 'pt'], 384: ['Rayquaza', 'cptf'], 448: ['Lucario', 'cptf'], 470: ['Leafeon', 'f'], 471: ['Glaceon', 'f'],
    658: ['Greninja', 'cptf'], 700: ['Sylveon', 'cptf'], 778: ['Mimikyu', 'ptf']
  };
  function ficheObjets(c) {
    const o = PKM && c && c.dex ? OBJETS[c.dex] : null;
    if (!o) return '';
    const en = o[0], nm = pokeName(c.dex), items = [];
    const add = (store, q, title, why) => items.push({ l: shopLink(store, q), title, why });
    if (o[1].includes('c')) add('amazon', `pokemon ${en} binder 9 pocket`, F('Classeur {0}', nm), tr('9 cases, aux couleurs du Pokémon'));
    if (o[1].includes('p')) add('amazon', `pokemon ${en} card sleeves`, F('Pochettes {0}', nm), tr('Pour protéger cette carte'));
    if (o[1].includes('t')) add('amazon', `pokemon ${en} playmat`, F('Tapis de jeu {0}', nm), tr('Pour poser tes cartes'));
    if (o[1].includes('f')) add('amazon', `funko pop ${en}`, F('Figurine {0}', nm), tr('Pour ton étagère'));
    return `<div class="pad" style="margin-top:16px"><div class="panel rv-list"><div class="between rv-head"><b>${esc(F('À l’image de {0}', nm))}</b></div>
    ${items.map(x => `<a class="rv-row" href="${esc(x.l.url)}" target="_blank" rel="noopener${x.l.partner ? ' sponsored' : ''}"><span class="mid"><b>${esc(x.title)}</b><span class="small">${esc(x.why)} · ${esc(x.l.name)} · ${esc(linkTag(x.l))}</span></span><span class="btn small">${esc(tr('Voir'))}</span></a>`).join('')}</div>
    ${items.some(x => x.l.partner && x.l.name === 'Amazon') ? `<div class="small" style="margin-top:8px">${esc(tr('En tant que Partenaire Amazon, CallIt! réalise un bénéfice sur les achats remplissant les conditions requises.'))}</div>` : ''}</div>`;
  }

  const careBtn = () => (collection.length || sealedCol.length ? `<a class="btn small" href="#/soin">${icon('shield', 16)}<span>${esc(tr('Prendre soin'))}</span></a>` : '');

  /* ---------- 3. Jauge d'assurance ---------- */
  // À partir de 1 500 € de collection. Proposée une fois en grand, puis sur une ligne ; « Déjà bien assurée » la masque.
  const INS_ON = false; // 26/11/2026 : Jérémie ne veut pas encore proposer l'assurance. Mettre true pour l'afficher.
  const INS_MIN = 1500;
  let ins = load('assurance', {}); // { cap (dans la devise affichée), cur, done, later }
  const saveIns = () => save('assurance', ins);
  const INS_LINKS = { // contrats « collection » repérés le 26/11/2026 (aucun partenariat)
    FR: [['Hiscox', 'https://www.hiscox.fr/']], DE: [['Hiscox', 'https://www.hiscox.de/']], AT: [['Hiscox', 'https://www.hiscox.de/']],
    ES: [['Hiscox', 'https://www.hiscox.es/']], BE: [['Hiscox', 'https://www.hiscox.be/']], NL: [['Hiscox', 'https://www.hiscox.nl/']],
    GB: [['Assetsure', 'https://www.assetsure.co.uk/'], ['Hiscox', 'https://www.hiscox.co.uk/']]
  };
  function insurance(p) {
    if (!INS_ON || !p || ins.done || !(p.value >= toUser(INS_MIN))) return '';
    const cur = userCur(), cap = ins.cap > 0 && ins.cur === cur ? ins.cap : null;
    if (ins.later && !INS.open && cap == null) return `<div class="pad" style="margin-top:12px"><button class="linkbtn small" data-rev="insopen">${icon('shield', 14)} ${esc(tr('Ta collection est-elle bien assurée ?'))}</button></div>`;
    const pc = cap != null ? Math.min(100, Math.round(cap / p.value * 100)) : null, miss = cap != null ? p.value - cap : 0;
    const links = (INS_LINKS[S.country] || []);
    return `<div class="pad" style="margin-top:14px"><div class="panel stack rv-ins" style="gap:10px">
      <b style="font-size:var(--t-m)">${esc(tr('Ta collection est-elle bien assurée ?'))}</b>
      <label class="between" style="gap:12px"><span class="sub">${esc(tr('Plafond « objets de valeur » de ton contrat'))}</span><span class="rv-cap"><input data-rev="cap" inputmode="decimal" value="${cap != null ? esc(String(cap)) : ''}" placeholder="${esc(money(toUser(INS_MIN), null, 0))}" aria-label="${esc(tr('Plafond de ton contrat'))}"></span></label>
      ${pc != null ? `<div class="between"><span class="sub">${esc(tr('Ta collection est couverte à'))}</span><b class="num rv-pc ${pc < 100 ? 'loss' : 'gain'}">${pc} %</b></div>
      <span class="bar rv-bar${pc < 100 ? ' low' : ''}"><span style="width:${pc}%"></span></span>
      <div class="small">${miss > 0 ? esc(F('Il manque {0}.', money(miss, null, 0))) + ' ' : esc(tr('Ton plafond couvre la valeur estimée.')) + ' '}${esc(tr('Le plafond est écrit dans tes conditions particulières, souvent sous « objets de valeur ».'))}</div>`
      : `<div class="small">${esc(F('Ta collection vaut environ {0}. Beaucoup de contrats habitation couvrent moins pour les objets de valeur.', money(p.value, null, 0)))}</div>`}
      ${links.length ? `<div class="small">${esc(tr('Contrats pour collections :'))} ${links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' · ')} <span>(${esc(tr('liens externes, sans commission'))})</span></div>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-rev="insdone">${esc(tr('Déjà bien assurée'))}</button>${ins.later ? '' : `<button class="btn small" data-rev="inslater">${esc(tr('Plus tard'))}</button>`}</div>
    </div></div>`;
  }
  const INS = { open: false };

  // Profil : la liste de ses préférés du jeu affiché, modifiable à tout moment
  const prefsRow = () => { const fs = myFavs(); return `<a class="setrow" href="#/preferes" style="text-decoration:none"><span><b style="font-size:var(--t-m)">${esc(tr('Mes préférés'))}</b><div class="small">${esc(fs.length ? fs.map(favLabel).slice(0, 4).join(', ') + (fs.length > 4 ? '…' : '') : tr('Univers, sets, personnages ou joueurs que tu suis'))}</div></span>${icon('heart')}</a>`; };
  window.CallItRevenus = { encheresFavs, intro: introHtml, introReset: () => { INTRO.q = ''; }, home: homeFavs, careBtn, insurance, prefsRow, shopLink, objets: ficheObjets };

  /* ---------- Première ouverture : « Tes préférés » de chaque jeu choisi (12/12/2026, Jérémie) ----------
     Un écran par jeu coché sur « Tes jeux ». Les cartes des autres jeux ne sont pas encore chargées : on propose la
     liste des noms connus (SUGG, univers Magic, Pokémon les plus demandés) et on garde ce qui est choisi dans favs[jeu]. */
  const INTRO = { q: '' };
  const introSugg = g => {
    if (g === 'pkm') return POKE_TOP.slice(0, 18).map(d => ({ t: 'dex', v: String(d), l: speciesName(d) || pokeName(d) }));
    if (g === 'mtg') return UNIV_ALL.slice(0, 12).map(f => ({ t: 'u', v: f.v, l: f.l }));
    if (g === 'sport') return Object.keys(SPORT_NAME).filter(k => k !== 'autre').map(k => ({ t: 'sport', v: k, l: SPORT_NAME[k] }))
      .concat(['foot', 'f1', 'basket', 'tennis'].flatMap(k => (SPORT_KNOWN[k] || []).slice(0, 3).map(x => ({ t: 'q', v: x, l: x, sp: k }))));
    return (SUGG[g] || []).map(x => ({ t: 'q', v: x, l: x }));
  };
  const introFavs = g => (Array.isArray(favs[g]) ? favs[g] : []);
  function introFind(g, q) {
    const t = norm(q).trim(); if (!t) return [];
    if (g === 'pkm') return Object.keys(DB.species || {}).map(d => ({ t: 'dex', v: String(d), l: speciesName(d) || DB.species[d] }))
      .filter(f => norm(f.l).startsWith(t)).slice(0, 8);
    return introSugg(g).filter(f => norm(tr(f.l)).includes(t));
  }
  function introChips(g) {
    const on = introFavs(g), q = INTRO.q, found = q ? introFind(g, q) : [];
    const list = (q ? found : introSugg(g)).slice();
    if (!q) for (const f of on) if (!list.some(x => favId(x) === favId(f))) list.push(f);
    const chip = f => chipFx(f, on.some(x => favId(x) === favId(f)), 'ifav', ` data-g="${g}"`);
    const libre = q && g !== 'pkm' && !found.some(f => norm(f.l) === norm(q)) ? `<button class="chip" data-rev="ifav" data-g="${g}" data-t="q" data-v="${esc(q.trim())}" data-l="${esc(q.trim())}">+ ${esc(F('Ajouter « {0} »', q.trim()))}</button>` : '';
    return `<div class="chips wrap in-chips">${list.map(chip).join('')}${libre}</div>${q && !list.length && !libre ? `<div class="small in-vide">${esc(tr('Aucun nom trouvé.'))}</div>` : ''}`;
  }
  const introCompte = n => n ? F(n === 1 ? '{0} choisi' : '{0} choisis', `<b>${n}</b>`) : '';
  function introHtml(g) {
    const [title] = ASK[g] || ASK.pkm, n = introFavs(g).length;
    return `<h1 class="in-h">${esc(tr(title)).replace(/ ([?!:])/g, '&nbsp;$1')}</h1>
    <p class="in-sub">${esc(tr('On te montrera d’abord leurs cartes. Choisis-en autant que tu veux.'))}</p>
    <label class="in-search">${icon('search', 18)}<input type="search" data-rev="ifind" data-g="${g}" value="${esc(INTRO.q)}" autocomplete="off" enterkeyhint="search" placeholder="${esc(g === 'pkm' ? tr('Chercher un Pokémon') : tr('Chercher ou ajouter un nom'))}" aria-label="${esc(tr('Chercher'))}"></label>
    <div id="in-chips">${introChips(g)}</div>
    <p class="in-compte" id="in-compte">${introCompte(n)}</p>`;
  }
  function introToggle(el) {
    const g = el.dataset.g, f = { t: el.dataset.t, v: el.dataset.v, l: el.dataset.l }; if (el.dataset.sp) f.sp = el.dataset.sp;
    const list = introFavs(g).slice(), i = list.findIndex(x => favId(x) === favId(f));
    if (i >= 0) list.splice(i, 1); else list.push(f);
    favs[g] = list; saveFavs(); INTRO.q = '';
    const inp = document.querySelector('[data-rev="ifind"]'); if (inp) inp.value = '';
    const box = document.getElementById('in-chips'); if (box) box.innerHTML = introChips(g);
    const c = document.getElementById('in-compte'); if (c) c.innerHTML = introCompte(list.length);
  }
  document.addEventListener('input', e => {
    const el = e.target; if (!el.dataset || el.dataset.rev !== 'ifind') return;
    INTRO.q = el.value; const box = document.getElementById('in-chips'); if (box) box.innerHTML = introChips(el.dataset.g);
  });
  document.addEventListener('keydown', e => {
    const el = e.target; if (e.key !== 'Enter' || !el.dataset || el.dataset.rev !== 'ifind') return;
    e.preventDefault(); const b = document.querySelector('#in-chips [data-rev="ifav"]:not(.on)'); if (b && INTRO.q.trim()) introToggle(b);
  });

  /* ---------- Actions ---------- */
  function toggleFav(el) {
    const f = { t: el.dataset.t, v: el.dataset.v, l: el.dataset.l }; if (el.dataset.sp) f.sp = el.dataset.sp;
    const list = myFavs().slice(), i = list.findIndex(x => favId(x) === favId(f));
    if (i >= 0) list.splice(i, 1); else list.push(f);
    favs[GAME] = list; saveFavs();
    if (i < 0) VIT.cur = favId(f); else if (VIT.cur === favId(f)) VIT.cur = null;
    if (el.dataset.go) INV.keep = GAME; // bloc de l'accueil : on reste sur l'accueil
    VIT.anim = i < 0 && route() === 'preferes'; sansSaut(render);
  }
  const INV = { keep: null };
  function sansSaut(fn) {
    const y = window.scrollY; fn(); window.scrollTo(0, y);
    if (VIT.anim && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      const c = document.querySelector('.rv-vit-carte'), t = document.querySelector('.rv-vit-info');
      if (c && c.animate) c.animate([{ transform: 'translateY(14px) rotate(-3deg) scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
      if (t && t.animate) t.animate([{ transform: 'translateX(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: 80, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
    VIT.anim = false;
  }
  function addTyped(v) {
    v = (v || '').trim(); if (!v) return;
    let f = null;
    if (PKM) { // un nom de Pokémon → ce Pokémon (toutes ses cartes) ; sinon le nom tel quel
      const t = norm(v), dex = Object.keys(DB.species).find(d => norm(DB.species[d]) === t) || (CARDS.find(c => c.dex && Object.values(c.n).some(x => norm(x) === t)) || {}).dex;
      if (dex) f = { t: 'dex', v: String(dex), l: pokeName(dex) };
    }
    if (!f) f = { t: 'q', v, l: v };
    if (!favCount(f)) { FAV.err = tr('Aucune carte ne porte ce nom.'); render(); return; }
    FAV.add = false; FAV.err = '';
    if (!isFav(f)) { favs[GAME] = myFavs().concat(f); saveFavs(); }
    render();
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-rev]'); if (!el || el.tagName === 'INPUT' || el.tagName === 'FORM') return;
    const a = el.dataset.rev;
    if (a === 'fav') toggleFav(el);
    else if (a === 'ifav') introToggle(el);
    else if (a === 'mtgcat') { const c = mtgCats().slice(), i = c.indexOf(el.dataset.v); if (i >= 0) c.splice(i, 1); else c.push(el.dataset.v); save('mtgcat', c); if (el.dataset.go) INV.keep = GAME; sansSaut(render); }
    else if (a === 'favadd') { FAV.add = true; FAV.err = ''; render(); const i = document.getElementById('rvq'); if (i) i.focus(); }
    else if (a === 'later') { const l = load('favs-later', {}); l[GAME] = 1; save('favs-later', l); render(); }
    else if (a === 'soin') { SOIN.tab = el.dataset.v; render(); }
    else if (a === 'insdone') { ins.done = true; saveIns(); render(); toast(tr('C’est noté')); }
    else if (a === 'inslater') { ins.later = true; INS.open = false; saveIns(); render(); }
    else if (a === 'insopen') { INS.open = true; render(); }
  });
  document.addEventListener('submit', e => {
    if (!e.target.matches || !e.target.matches('[data-rev="favform"]')) return;
    e.preventDefault(); addTyped((e.target.querySelector('input') || {}).value);
  });
  document.addEventListener('change', e => {
    if (!e.target.dataset || e.target.dataset.rev !== 'cap') return;
    const v = parseFloat(String(e.target.value).replace(/[\s  ]/g, '').replace(',', '.'));
    ins.cap = v > 0 ? Math.round(v) : null; ins.cur = userCur(); saveIns(); render();
  });

  /* ---------- Branchement dans l'appli ---------- */
  const route = () => parseHash().parts[0];
  const baseRender = render;
  render = function (keepFocus) {
    const r = DB && S.face ? route() : '';
    if (r === 'preferes' || r === 'soin') {
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      app.innerHTML = r === 'preferes' ? viewFavs(parseHash().q) : viewSoin();
      document.title = tr(r === 'preferes' ? 'Tes préférés' : 'Prendre soin de tes cartes') + ' · CallIt!';
      const on = app.querySelector('.rv-tab.on'), bar = on && on.parentNode;
      if (on && on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = on.offsetLeft - 16;
      return;
    }
    baseRender(keepFocus);
  };
  if (DB && S.face && /^(preferes|soin)$/.test(route())) render();
})();
