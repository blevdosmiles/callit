'use strict';
/* Les cartes d'un set, et le passage scellé ↔ cartes (25/12/2026, demande de Jérémie : « regarder tous les singles comme sur Cardmarket
   et pouvoir trier selon le prix », « naviguer d'un scellé à une carte facilement »).
   Page d'un set (#/recherche?set=…) : ses cartes dès le premier écran, les plus chères d'abord, à trier et à filtrer par rareté (&r=…).
   « Cartes / Scellés » y garde le set ; la fiche d'un scellé et la liste des Scellés mènent aux cartes de son set. */
(() => {
  const TRIS = [['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['num', 'par numéro'], ['nom', 'par nom'], ['hausse', 'plus fortes hausses']];
  let tri = load('setTri', 'prix-'); if (!TRIS.some(t => t[0] === tri)) tri = 'prix-';
  const enSet = params => { const s = params.get('set'); return s != null && !!DB.sets[+s] && !params.get('cameo'); };
  const cartes = si => CARDS.filter(c => c.s === si);
  const cote = c => { const p = price(c); return p == null ? -1 : p; };

  /* Raretés du set, les plus rares d'abord : hors des communes, peu communes et rares, l'ordre des numéros suit celui des raretés.
     Autres jeux : le numéro n'en dit rien, la cote du milieu de chaque rareté fait l'ordre */
  const nomRar = c => { const r = rar(c); return !r || r === 'None' ? tr('Autres') : rarFr(c) || tr('Autres'); };
  const cle = c => { const r = rar(c); return !r || r === 'None' || !rarFr(c) ? '-' : rarFr(c); };
  const BASE = { Common: 0, Uncommon: 1, Rare: 2, 'Rare Holo': 3, 'Holo Rare': 3 };
  let memo = null;
  function raretes(si) {
    if (memo && memo.si === si && memo.cards === CARDS && memo.nb === CARDS.length) return memo.l;
    const by = new Map();
    cartes(si).sort(cmpNum).forEach((c, i) => { const k = cle(c), g = by.get(k) || { k, nom: nomRar(c), n: 0, pos: 0, base: BASE[rar(c)], prix: [] }; g.n++; g.pos += i; g.prix.push(Math.max(0, cote(c))); by.set(k, g); });
    const rang = g => (g.k === '-' ? -1 : !PKM ? g.prix.sort((a, b) => a - b)[g.n >> 1] : g.base != null ? g.base : 10 + g.pos / g.n);
    memo = { si, cards: CARDS, nb: CARDS.length, l: [...by.values()].sort((a, b) => rang(b) - rang(a)) };
    return memo.l;
  }

  // Les cartes trouvées dans le set, filtrées et triées
  function ranger(res, params) {
    const r = params.get('r'), l = r ? res.filter(c => cle(c) === r) : res.slice();
    if (tri === 'hausse') { const v = new Map(l.map(c => [c, evolSur(c)])), h = c => (v.get(c) == null ? -9 : v.get(c)); return l.sort((a, b) => h(b) - h(a) || cote(b) - cote(a)); }
    if (tri === 'num') return l.sort(cmpNum);
    if (tri === 'nom') { const n = new Map(l.map(c => [c, cardName(c)])); return l.sort((a, b) => n.get(a).localeCompare(n.get(b), LOCALE) || cmpNum(a, b)); }
    if (tri === 'prix+') return l.sort((a, b) => (cote(a) < 0) - (cote(b) < 0) || cote(a) - cote(b) || cmpNum(a, b));
    return l.sort((a, b) => cote(b) - cote(a) || cmpNum(a, b));
  }

  /* Au-dessus des cartes : la valeur du set, ses raretés, puis le nombre de cartes et le tri */
  function haut(params) {
    const si = +params.get('set'), ix = setIndex(si), cocher = !DB.sets[si].x && window.CallItCollection, l = raretes(si), r = params.get('r');
    const k = codesSet(DB.sets[si]) ? `<span data-noi18n>${esc(codesSet(DB.sets[si]))}</span>` : '';
    const v = ix.full.n >= 3 ? `<span class="st-val">${k}<span>${F('Set complet ≈ {0}', `<b class="num">${eur(ix.full.v)}</b>`)}</span></span>` : `<span>${k}</span>`;
    return `<div class="pad between st-haut">${v}${cocher ? `<a class="linkbtn small" href="#/set/${si}">${tr('Cocher les cartes que j’ai')}</a>` : ''}</div>
    ${l.length > 1 ? `<div class="pad chips scroll st-rar" role="group" aria-label="${esc(tr('Rareté'))}">${[{ k: '', nom: tr('Toutes') }, ...l].map(g => `<button type="button" class="chip${(r || '') === g.k ? ' on' : ''}" data-st-r="${esc(g.k)}" aria-pressed="${(r || '') === g.k}">${esc(g.nom)}${g.n ? `<span class="st-n">${g.n}</span>` : ''}</button>`).join('')}</div>` : ''}`;
  }
  const choix = () => `<select data-st-tri style="border:0;background:transparent;font-weight:600">${TRIS.filter(([k]) => k !== 'hausse' || EVOL || k === tri).map(([k, t]) => `<option value="${k}" ${k === tri ? 'selected' : ''}>${tr(t)}</option>`).join('')}</select>`;
  // Dans un set, son nom ne se répète pas sous chaque carte : le numéro et la rareté à la place, et la cote qui sert au tri
  const sous = c => numImprime(c) + (cle(c) === '-' ? '' : ' · ' + tr(rarFr(c)));
  /* Sous l'image, le symbole de rareté comme sur la carte, à gauche du numéro (Jérémie, 26/12/2026 : « plutôt que écrit SIR, mettre les logos de
     rareté »). Rond, losange et étoile depuis toujours ; étoiles de couleur depuis Écarlate et Violet (2023) ; lettres imprimées sur les cartes
     japonaises modernes. Une rareté dont le symbole n'est pas certain reste écrite, après le numéro. */
  const ETOILE = 'M8 1.2l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12.2l-4.3 2.4.9-4.9L1 6.3l4.9-.6z';
  const etoiles = (...l) => `<svg viewBox="0 0 ${l.length * 14 + 2} 16" width="${(l.length * 14 + 2) * .8}" height="12.8" aria-hidden="true">${l.map((k, i) => `<path class="rs-${k}" transform="translate(${i * 14} 0)" d="${ETOILE}"/>`).join('')}</svg>`;
  const forme = d => `<svg viewBox="0 0 16 16" width="12.8" height="12.8" aria-hidden="true">${d}</svg>`;
  const BASES = { Common: forme('<circle class="rs-n" cx="8" cy="8.5" r="4.6"/>'), Uncommon: forme('<path class="rs-n" d="M8 2.6l5.6 5.9L8 14.4 2.4 8.5z"/>'), Rare: etoiles('n') };
  const SYMB = { 'Double rare': etoiles('n', 'n'), 'Ultra Rare': etoiles('a', 'a'), 'Illustration rare': etoiles('o'), 'Special illustration rare': etoiles('o', 'o'), 'Hyper rare': etoiles('o', 'o', 'o'), 'Mega Hyper Rare': etoiles('m'), 'Mega Attack Rare': etoiles('r', 'v'), 'ACE SPEC Rare': etoiles('r') };
  const LETTRES = { 'Double rare': 'RR', 'Triple Rare': 'RRR', 'Ultra Rare': 'SR', 'Illustration rare': 'AR', 'Special illustration rare': 'SAR', 'Character Rare': 'CHR', 'Character Super Rare': 'CSR' };
  function symbole(c) {
    const r = rar(c), s = c.set, d = s.date || ''; if (!PKM || !r) return '';
    if (s.reg === 'ja') return LETTRES[r] && c.langs.includes('ja') ? `<b class="rs-l">${LETTRES[r]}</b>` : '';
    return BASES[r] || (d >= '2023-03' && SYMB[r]) || '';
  }
  function ligneNum(c) {
    const s = symbole(c), n = cle(c) === '-' ? '' : tr(rarFr(c));
    return s ? `<span class="rs"><span class="rs-s" role="img" title="${esc(n)}" aria-label="${esc(n)}">${s}</span>${esc(numImprime(c))}</span>` : `<span>${esc(numImprime(c) + (n ? ' · ' + n : ''))}</span>`;
  }
  // Le nom d'une carte tient sur une ligne : un peu plus petit s'il le faut (« Méga-Amphinobi-ex » passait sur deux)
  function noms() {
    const grille = parseHash().q.get('set') != null, l = [...document.querySelectorAll(grille ? '#app .grid .tile .nm' : '#app .st-bande .nm')]; if (!l.length) return;
    l.forEach(e => { e.style.whiteSpace = 'nowrap'; e.style.display = 'block'; }); const k = l.map(e => e.scrollWidth / e.clientWidth);
    l.forEach((e, i) => { if (grille && k[i] > 1.22) e.style.whiteSpace = e.style.display = ''; else if (k[i] > 1) e.style.fontSize = Math.max(10.5, 13 / k[i] - .2).toFixed(1) + 'px'; }); // page du set : un nom vraiment long garde ses deux lignes
  }
  const prix = c => { const p = price(c), h = tri === 'hausse' ? evolSur(c) : null; return p > 0 ? `<b>${eur(p)}</b>${h != null ? ' ' + pct(h) : ''}` : tr('pas de cote'); };

  /* Sets d'Asie (25/12/2026, Jérémie : « y a beaucoup de recherches sur les 151C, gem pack chase card »). Cardmarket écrit le code du
     set devant les produits chinois (« CSV3C: … ») et le nom anglais seul pour les japonais, que la base n'a pas : le voici. */
  const ANGLAIS = Object.fromEntries(`PMCG1 Expansion Pack|PMCG3 Mystery of the Fossils|PMCG4 Rocket Gang|PMCG5 Leaders' Stadium|PMCG6 Challenge from the Darkness
neo1 Gold, Silver, to a New World...|neo2 Crossing the Ruins...|neo3 Awakening Legends|neo4 Darkness, and to Light...|VS1 Pokémon Card VS|E1 Base Expansion Pack|E2 The Town on No Map|E3 Wind from the Sea|E4 Split Earth|E5 Mysterious Mountains
ADV1 ADV Expansion Pack|PCG1 Flight of Legends|PCG2 Clash of the Blue Sky|PCG3 Rocket Gang Strikes Back|PCG4 Golden Sky, Silvery Ocean|PCG5 Mirage Forest|PCG6 Holon Research Tower|PCG7 Holon Phantom|PCG8 Miracle Crystal|PCG9 Offense and Defense of the Furthest Ends
BW8a Spiral Force|CP1 Magma Gang VS Aqua Gang|CP2 Legendary Shine Collection
SM1M Collection Moon|SM1S Collection Sun|SM1p Strength Expansion Pack Sun & Moon|SM2K Islands Await You|SM2L Alolan Moonlight|SM2p Facing a New Trial|SM3H To Have Seen the Battle Rainbow|SM3N Darkness that Consumes Light|SM4A Ultradimensional Beasts|SM4S Awakened Heroes|SM4p GX Battle Boost
SM5M Ultra Moon|SM5S Ultra Sun|SM5p Ultra Force|SM6a Dragon Storm|SM6b Champion Road|SM7 Sky-Splitting Charisma|SM7a Thunderclap Spark|SM7b Fairy Rise|SM8 Super-Burst Impact|SM8a Dark Order|SM8b GX Ultra Shiny|SM9 Tag Bolt|SM9a Night Unison|SM9b Full Metal Wall
SM10 Double Blaze|SM10a GG End|SM10b Sky Legend|SM11 Miracle Twin|SM11a Remix Bout|SM11b Dream League|SM12 Alter Genesis|SM12a Tag Team GX: Tag All Stars
S4 Shocking Volt Tackle|S4a Shiny Star V|S5I Single Strike Master|S5R Rapid Strike Master|S5a Matchless Fighters|S6H Silver Lance|S6K Jet Black Spirit|S6a Eevee Heroes|S7D Towering Perfection|S7R Blue Sky Stream|S8 Fusion Arts|S8a 25th Anniversary Collection|S8b VMAX Climax
S9 Star Birth|S9a Battle Region|S10D Time Gazer|S10P Space Juggler|S10a Dark Phantasma|S11 Lost Abyss|S11a Incandescent Arcana|S12 Paradigm Trigger|S12a VSTAR Universe
SV1S Scarlet ex|SV1V Violet ex|SV1a Triplet Beat|SV2D Clay Burst|SV2P Snow Hazard|SV2a Pokémon Card 151|SV3 Ruler of the Black Flame|SV3a Raging Surf|SV4K Ancient Roar|SV4M Future Flash|SV4a Shiny Treasure ex|SV5K Wild Force|SV5M Cyber Judge|SV5a Crimson Haze
SV6 Mask of Change|SV6a Night Wanderer|SV7 Stellar Miracle|SV7a Paradise Dragona|SV8 Super Electric Breaker|SV8a Terastal Festival ex|SV9 Battle Partners|SV9a Heat Wave Arena|SV10 The Glory of Team Rocket
SV3s Black Sparkle|SV4s Paradox Encounters|SV5s Ace Paradox|SV6s Transfiguration Mask|SV7s Stellar Guidance|SV8s Stellar Lightning|SV9s Bonds of Destiny
M1L Mega Brave|M1S Mega Symphonia|M2 Inferno X|M2a MEGA Dream ex|M3 Nihil Zero|M4 Ninja Spinner|M5 Abyss Eye|M6 Storm Emeralda`.split(/[|\n]/).map(l => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]));
  // Noms que portent aussi des sets internationaux : seulement si le produit se dit japonais (« Black Bolt JP Booster »)
  const PARTAGES = { 'forbidden light': 'SM6', 'shining legends': 'SM3p', 'black bolt': 'SV11B', 'white flare': 'SV11W', '30th celebration': 'M6a', 'pokémon go': 'S10b' };
  const PIEGES = { 'expansion pack 20th anniversary': '', 'single strike & rapid strike master': '', 'scarlet ex & violet ex': '', 'black bolt / white flare': '', 'black bolt/white flare': '', 'black bolt & white flare': '', 'scarlet & violet ex': '' }; // deux sets, ou un autre
  const parNom = o => Object.entries(o).sort((a, b) => b[0].length - a[0].length);
  const NOMS = parNom({ ...Object.fromEntries(Object.entries(ANGLAIS).map(([id, n]) => [n.toLowerCase(), id])), ...PIEGES }), NOMS_ASIE = parNom({ ...Object.fromEntries(NOMS), ...PARTAGES });
  const trouveNom = (nm, l, debut) => { const m = l.find(([n]) => { const i = nm.indexOf(n); return i >= 0 && (!debut || !i) && !/[a-z0-9]/.test(nm[i - 1] || '') && !/[a-z0-9]/.test(nm[i + n.length] || ''); }); return m ? m[1] : ''; };
  // Code du set d'Asie d'un produit scellé d'après son nom ('' : aucun) ; asie : le produit se dit lui-même asiatique
  function asie(nom, asiatique) {
    const nm = nom.toLowerCase().replace(/[’']/g, "'"), code = /^((?:cs|cbb|cm|151)[a-z\d.]*c)\b/i.exec(nom), gem = /^gem pack vol\. ?(\d+)/.exec(nm);
    if (code) return code[1];
    if (/collector's figure box/.test(nm)) return ''; // coffret chinois : les cartes japonaises du même nom ne sont pas celles qu'il contient
    if (gem) return 'CBB' + gem[1] + 'C';
    if (/^collect 151\b/.test(nm)) return '151C';
    return trouveNom(nm, asiatique ? NOMS_ASIE : NOMS, !asiatique);
  }
  let codes = null;
  const setAsie = x => { if (!codes || codes.db !== DB) codes = { db: DB, m: new Map(DB.sets.filter(s => s.reg === 'ja').map(s => [s.id, s])) }; return codes.m.get(asie(x.name, x.asia)) || null; };
  const nom = st => (ANGLAIS[st.id] && st.reg === 'ja' ? ANGLAIS[st.id] + ' · ' + st.id : setName(st));

  /* Ce que les joueurs tapent : « gempack 4 », « 151 c », « gem pack vol.4 », « 151c chase card ». rend les mots à chercher, et
     cher : vrai si l'on demande les cartes les plus chères */
  function mots(l) {
    const t = l.flatMap(m => {
      const g = /^gempacks?(\d*)$/.exec(m), v = /^vol(?:ume)?\.?(\d*)$/.exec(m);
      return g ? ['gem', 'pack', g[1]].filter(Boolean) : v ? ['vol', v[1]].filter(Boolean) : [m];
    });
    const i = t.indexOf('151'); if (i >= 0 && t[i + 1] === 'c') t.splice(i, 2, '151c');
    const cher = t.length > 1 && t.some(m => /^(chase|hits?)$/.test(m)), r = cher ? t.filter(m => !/^(chase|hits?|cards?|cartes?)$/.test(m)) : t;
    return r.length ? { l: r, cher } : { l: t, cher: false };
  }
  // Une recherche qui nomme un set (« 151c », « gem pack ») : ses cartes les plus chères d'abord, comme sur la page du set. Rend le test « cette carte est du set nommé »
  function parPrix(l, res) {
    if (!l.length || !res.length) return null;
    const vu = new Map(), dans = c => { let v = vu.get(c.s); if (v === undefined) { const st = c.set, h = norm([...Object.values(st.name || {}), st.id, ...codesTapes(st).filter(k => k !== 'mew'), st.reg === 'ja' ? ANGLAIS[st.id] || '' : ''].join(' | ')); vu.set(c.s, v = l.every(m => h.includes(m))); } return v; };
    let n = 0; for (const x of res) if (dans(x[0])) n++;
    return n >= res.length * 0.5 ? dans : null;
  }

  /* Une collection cherchée par son nom : elle est proposée au-dessus des cartes */
  function trouves(q, res) {
    const l0 = mots(norm((q || '').trim()).split(/\s+/).filter(Boolean)).l, n = l0.join(' '); if (n.length < 3) return '';
    const debut = (t, m) => (' ' + t.replace(/[^\p{L}\p{N}]+/gu, ' ')).includes(' ' + m);
    const tops = setTops(), carte = res.slice(0, 20).some(c => l0.every(m => Object.values(c.n || {}).some(x => typeof x === 'string' && norm(x).includes(m))));
    const l = [];
    DB.sets.forEach((st, i) => {
      if (st.x || !tops.has(i)) return;
      const noms = [...new Set([setName(st), st.id, ...codesTapes(st).filter(k => k !== 'mew'), st.reg === 'ja' ? ANGLAIS[st.id] : '', ...Object.values(st.name || {})])].filter(x => x && typeof x === 'string').map(norm).filter(x => l0.every(m => debut(x, m)));
      if (!noms.length) return;
      const part = Math.max(...noms.map(x => n.length / x.length));
      if (part >= 0.6 || !carte) l.push([part, i]);
    });
    const code = n !== 'mew' && setsParCode(n.replace(/ /g, '')); // « cri », « me4 » : ce set-là, pas ceux dont le nom commence pareil
    if (code) { const x = l.filter(([, i]) => code.has(DB.sets[i])); if (x.length) l.splice(0, l.length, ...x); }
    l.sort((a, b) => b[0] - a[0] || (DB.sets[b[1]].date || '').localeCompare(DB.sets[a[1]].date || ''));
    if (l.length > 3) return `<div class="hrow st-rangee">${l.slice(0, 12).map(([, i]) => vignette(i)).join('')}</div>`; // « gem pack » : sept volumes, côte à côte
    return l.length ? `<div class="pad st-trouves">${l.map(([, i]) => ligne(i)).join('')}</div>` : '';
  }
  const chev = '<svg class="st-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  // Gem Pack : le vrai sachet, pas la carte la plus chère (Jérémie, 25/12/2026). Images officielles de pokemon.cn, les mêmes que les boosters scellés
  const image = (st, t) => { const v = /^CBB([1-7])C$/.exec(st.id); return v ? `<img class="st-sachet" src="${surSite('salle3d/boites/900000' + v[1] + '.webp')}" alt="" loading="lazy">` : cimg(t.ci); };
  function ligne(i) {
    const st = DB.sets[i], t = setTops().get(i);
    return `<a class="seal-coll" href="#/recherche?set=${i}"><span class="thumb set-chase">${image(st, t)}</span><span class="mid"><b data-noi18n>${esc(nom(st))}</b><span>${st.reg === 'en' && codesSet(st) ? esc(codesSet(st)) + ' · ' : ''}${t.p ? F(t.n > 1 ? '{0} cartes · la plus chère : {1}' : '{0} carte · la plus chère : {1}', t.n, eur(t.p)) : F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n)}</span></span>${chev}</a>`;
  }

  const vignette = i => { const st = DB.sets[i], t = setTops().get(i); return `<a class="st-vig" href="#/recherche?set=${i}"><span class="thumb">${image(st, t)}</span><b data-noi18n>${esc(nom(st))}</b><span>${F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n)}</span></a>`; };

  /* Depuis un scellé */
  const rang = st => (st ? DB.sets.indexOf(st) : -1);
  // Liste des Scellés : sous le nom du set déplié
  function lien(st) {
    const i = rang(st), t = i < 0 ? null : setTops().get(i);
    return t ? `<a class="st-lien" href="#/recherche?set=${i}">${icon('search', 16)}<span>${F('Voir les {0} cartes du set', t.n)}</span>${chev}</a>` : '';
  }
  // Fiche d'un scellé : les cartes les plus chères de son set, puis le lien vers toutes
  // Retenues d'un produit au suivant : glisser entre deux scellés ne relit pas toutes les cartes à chaque fois
  let garde = {};
  function cheres(i) {
    if (garde.cards !== CARDS || garde.nb !== CARDS.length || garde.ex !== S.excluded.join() || garde.prix !== priceDate()) garde = { cards: CARDS, nb: CARDS.length, ex: S.excluded.join(), prix: priceDate(), m: new Map() };
    if (!garde.m.has(i)) garde.m.set(i, cartes(i).filter(c => !isHidden(c) && hasImg(c) && cote(c) > 0).sort((a, b) => cote(b) - cote(a)).slice(0, 12));
    return garde.m.get(i);
  }
  function bande(x) {
    const i = rang(sealSet(x)); if (i < 0) return '';
    const l = cheres(i); if (l.length < 3) return '';
    return `<div class="sect between"><h2 class="h2">${tr('Les cartes du set')}</h2><a class="sub" href="#/recherche?set=${i}">${F('Voir les {0}', setTops().get(i).n)}</a></div>
    <div class="hrow st-bande">${l.map(c => tile(c, { ligne: ligneNum(c), cote: `<b>${eur(price(c))}</b>` })).join('')}</div>`;
  }

  /* Chercher un scellé dans les cartes, ou une carte dans les scellés (Jérémie, 25/12/2026) : un lien vers l'autre liste, avec le même texte */
  const TYPES = /^(etbs?|displays?|boosters?|coffrets?|box(?:es)?|tins?|bundles?|blisters?|decks?|elite|trainer|scelles?)$/;
  const mines = q => mots(norm((q || '').trim()).split(/\s+/).filter(Boolean)).l;
  const versAutre = (q, t, n) => {
    const p = new URLSearchParams(t ? { t, q } : { q }), un = t ? 'Voir le produit scellé' : 'Voir la carte trouvée', des = t ? 'Voir les {0} produits scellés' : 'Voir les {0} cartes trouvées';
    return `<a class="st-lien" href="#/recherche?${p}">${icon('search', 16)}<span>${esc(n > 1 ? F(des, n.toLocaleString(LOCALE)) : tr(un))}</span>${chev}</a>`;
  };
  // Autant de produits que la liste des Scellés en montrera : toutes les langues, sauf celles exclues
  function nbScelles(q) {
    const l = mines(q), ex = excluded(), cache = asie => LANGS.map(x => x[0]).filter(c => ASIA.has(c) === asie).every(c => ex.has(c)), sans = [cache(false), cache(true)];
    return scellesDits(l).filter(x => !sans[+!!x.asia]).length;
  }
  const assez = q => (q || '').trim().length >= 3 && !/^\d+$/.test(q.trim());
  function versScelles(q, plus = '') { // plus : le lien des caméos, sur la même ligne
    // Les caméos d'abord (29/12/2026) : le lien des scellés arrive parfois 3 s après la page, et poussait celui des caméos de 217 px vers la droite
    const boite = l => l + plus ? `<div class="pad st-autre">${plus}${l}</div>` : '';
    if (!assez(q)) return boite('');
    if (!SEALED) return `<div class="pad st-autre">${plus}<span data-st-q="${esc(q.trim())}"></span></div>`; // pas encore chargés : la place est gardée, rien ne descend ensuite
    const n = nbScelles(q); return boite(n ? versAutre(q.trim(), 'scelles', n) : '');
  }
  function attendus() {
    if (!document.querySelector('[data-st-q]')) return;
    Promise.resolve(loadSealed()).then(() => { const el = document.querySelector('[data-st-q]'); if (!el || !SEALED) return; const q = el.dataset.stQ, n = nbScelles(q); el.removeAttribute('data-st-q'); if (n) el.innerHTML = versAutre(q, 'scelles', n); });
  }
  // Les cartes qui ont tous ces mots. « etb », « display 151 » : on veut une boîte, pas une carte
  let vuesQ = '', vuesN = 0;
  function versCartes(q) {
    if (!assez(q) || mines(q).some(m => TYPES.test(m))) return '';
    const k = q.trim() + '|' + S.excluded.join(); if (k !== vuesQ) { vuesQ = k; vuesN = (searchCards(new URLSearchParams({ q: q.trim() })) || []).filter(c => !isHidden(c)).length; }
    return vuesN ? `<div class="pad st-autre">${versAutre(q.trim(), '', vuesN)}</div>` : '';
  }

  // Même écran redessiné : la rangée des raretés reste là où le doigt l'a laissée
  const refaire = q => {
    const place = () => document.querySelector('.st-rar'), x = (place() || {}).scrollLeft || 0;
    history.replaceState(null, '', '#/recherche?' + q); shown = 60; render();
    if (place()) place().scrollLeft = x;
  };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-st-r]'); if (!b) return;
    const { q } = parseHash(); b.dataset.stR ? q.set('r', b.dataset.stR) : q.delete('r');
    refaire(q);
  });
  document.addEventListener('change', e => {
    if (!e.target.matches || !e.target.matches('[data-st-tri]')) return;
    tri = e.target.value; save('setTri', tri); refaire(parseHash().q);
  });

  /* Fiche d'un scellé : le produit devant une nébuleuse à ses couleurs (Jérémie, 25/12/2026), comme la carte sur sa fiche. La page se
     redessine quand les prix arrivent : le même fond est remis à sa place, sinon il repasserait par le noir. */
  let N = null;
  function scene() {
    noms();
    const h = document.querySelector('.seal-hero.ph'); if (!h || !window.CallItAttente || !CallItAttente.nebuleuse) return;
    const cle = location.hash.split('?')[0]; h.classList.add('neb');
    const ph = h.querySelector('.seal-photo'), src = ph && ph.getAttribute('src') || ph && (/url\(["']?([^"')]+)/.exec(ph.style.backgroundImage) || [])[1];
    const suite = window.CallItScelleSuivant; if (suite) suite.poser(h);
    if (N && N.cle === cle && !N.dort) { h.prepend(N.el); return; }
    // D'un scellé au suivant (scelle-suivant.js) : la même nébuleuse, ses teintes glissent vers celles du nouveau produit
    if (N && !N.dort && suite && suite.enCours()) { const me = N; me.cle = cle; h.prepend(me.el); const la = () => N === me && me.cle === cle && !me.dort, c = suite.palette(); if (c) CallItAttente.reteinter(me.el, c, la); else if (src && window.CallItCouleursImage) CallItCouleursImage(src).then(u => CallItAttente.reteinter(me.el, u, la)); return; }
    const el = document.createElement('div'), bg = document.createElement('div'), me = N = { cle, el, dort: false };
    el.className = 'seal-neb'; bg.className = 'aa-bg'; el.append(bg); h.prepend(el);
    const vivant = () => { if (!el.isConnected) me.dort = true; return !me.dort; };
    (src && window.CallItCouleursImage ? CallItCouleursImage(src) : Promise.resolve(null)).then(u => { if (vivant()) CallItAttente.nebuleuse(el, bg, u, vivant, true); });
  }

  window.CallItSet = { ligne: ligneNum, enSet, noms, ranger, haut, choix, sous, prix, trouves, lien, bande, versScelles, versCartes, attendus, scene, rang, asie, setAsie, nom, mots, parPrix, ANGLAIS };
  // Page déjà affichée quand ce fichier arrive (connexion lente, applis) : sans cela, pas de cartes du set avant la page suivante
  if (DB && S.face && /^#\/(recherche|scelle)\b/.test(location.hash)) render(true);
})();
