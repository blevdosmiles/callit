/* CallIt! · « Où l'acheter » (demandé par Jérémie le 04/12/2026, codé le 23/12/2026) : pour un produit scellé, les prix demandés
   en ce moment par plusieurs vendeurs, côte à côte. Montré sur la fiche produit de la Boutique 3D (boutique-3d.js).
   - eBay : plusieurs pays à la fois (cloudflare/ebay.js, /api/ebay/scelle), livraison vers le pays de l'utilisateur comprise
     quand eBay la donne. Le nom du produit ne suffit pas : boîtes en plastique, displays de 18, cartons de 6, autre extension
     sortent dans la même recherche. Chaque titre est donc relu ici, et une annonce douteuse n'est pas montrée.
   - Cardmarket : son guide de prix public (prix le plus bas, sinon prix moyen), sans livraison.
   - Amazon : un lien, sans prix (Amazon ne nous le donne pas).
   Règles de Jérémie : tout le monde est montré, payé ou non ; l'ordre ne dépend jamais d'une commission ; un lien partenaire est
   signalé. Aucun prix inventé : sans prix, c'est écrit.
   Le haut du fichier (lecture des titres) marche sans l'appli : outils/essai_ou_acheter.mjs le vérifie sur de vrais titres. */
(function (G) {
  'use strict';

  /* ---------- 1. Lire un titre d'annonce ---------- */
  // Sans accents, sans ponctuation, sans pluriel : « Évolutions Prismatiques » = « evolution prismatique »
  const brut = s => String(s || '').replace(/œ/gi, 'oe').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ᵉ°º]/g, 'e').toLowerCase();
  const plat = s => ' ' + brut(s).replace(/['’`´]s?\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .filter(m => m && !/^(et|and|und|e|y|the|of|de|des|du|d|la|le|les|l|a|der|die|das|di|del|della|dei|en|in|im|zu|zur)$/.test(m))
    .map(m => (m.length > 3 ? m.replace(/s$/, '') : m)).join(' ') + ' ';

  // Ce qui n'est jamais le produit neuf complet, quelle que soit la boîte cherchée
  const REFUS = [
    // Protections, rangements, boîtes vides, décoration
    /\b(plexi\w*|acryl\w*|protect\w*|protege\w*|protezion\w*|schutz\w*|schutzhulle\w*|boitier|etui|vitrine|presentoir|display case|case only|support|socle|stand|holder|teca|custodia|funda|magnet\w*|uv|cover|housse|spacer|3d print\w*|impression 3d|imprim\w* 3d|3d druck)\b/,
    /\b(vides?|empty|leer\w*|vuot\w*|vaci[ao]s?|no cards?|sans cartes?|sans booster\w*|ohne (karten|booster)|senza (carte|bustine)|sin (cartas|sobres)|box only|boite seule|nur (die )?(box|karton|verpackung)|solo (scatola|box|caja)|only (box|boxe))\b/,
    /\b(sleeve only|just sleeve|pochettes? seules?|dividers?|intercalaires?|separateurs?|trennkarten|divisori|playmat|tapis|spielmatte|tappetino|portfolio seul|des seuls?|dice only|energies? only|poster only)\b/,
    // Codes en ligne, cartes seules, notes de gradation
    /\b(codes?|online code|tcg live|ptcgo|digital\w*|email|psa|bgs|cgc|pca|beckett|graded|gradee?s?|single card|carte seule|promos?|promokarten?|mep ?\d+|svp ?\d+|swsh ?\d{3})\b/,
    // Déjà ouvert, regroupements au hasard, faux
    /\b(ouvert|opened|geoffnet|aperto|abierto|unsealed|non scelle|mystery|mystere|surprise pack|random|aleatoire|zufall\w*|casuale|repack\w*|custom|proxy|orica|fan ?made|replica|fake|handmade|fait main|sticker only|magnet|porte cle|keychain|schlusselanhanger|figurine seule|break|live|ouverture|opening)\b/,
    // Boîte abîmée, ou réserve écrite dans le titre
    /\b(abime\w*|enfonce\w*|dechir\w*|defaut|defect\w*|defekt\w*|damaged|dented|beschadigt|beschadigung|danneggiat\w*|danad[ao]|lire (?:la )?(?:desc\w*|annonce)|read desc\w*|beschreibung lesen|leggere desc\w*|leer desc\w*)\b/,
    // Choix à faire dans l'annonce : le prix écrit n'est pas forcément celui de cette boîte
    /\b(au choix|a choisir|choix|choose|pick|select\w*|auswahl|wahl|wahlen|a scelta|scegli|scelta|elegir|eleccion|a elegir|selection|different\w*|diverse|verschiedene|varie|varios|misto|mix|sortiert|assort\w*|variant\w*|each|par unite|per piece)\b/,
  ];
  // Plusieurs exemplaires vendus ensemble
  const LOT = /\b(lots?|lote|lotto|konvolut|sammlung|bundle of|set of|paket|case|carton|karton|cartone|caisse|sealed case|master case)\b|\b(x ?(?:[2-9]|[1-9]\d)|(?:[2-9]|[1-9]\d) ?x)\b|(?<!\d )\b[2-9] (?:displays?|etbs?|coffrets?|boxe?s?|top trainer|elite trainer|bundles?|upcs?|tins?)\b/;
  const LANGUES = [
    ['ja', /\b(japonais\w*|japanese|japanisch\w*|giapponese|japones\w*|jap|jpn|jp|japan|japon)\b/], ['ko', /\b(coreen\w*|korean\w*|koreanisch\w*|corean\w*|kor|kr|korea)\b/],
    ['zh', /\b(chinois\w*|chinese\w*|chinesisch\w*|cinese|chino|chn|cn|chs|cht|simplified|traditional|simplifie|taiwan\w*|hong kong)\b/], ['id', /\b(indonesi\w*|thai\w*|malais\w*|filipin\w*)\b/],
    ['fr', /\b(francais\w*|french|franzosisch\w*|francese|frances\w*|fr|fra|vf)\b/], ['de', /\b(allemand\w*|german|deutsch\w*|tedesc\w*|aleman\w*|de|deu|ger)\b/],
    ['it', /\b(italien\w*|italian\w*|italienisch\w*|it|ita)\b/], ['es', /\b(espagnol\w*|spanish|spanisch\w*|spagnol\w*|espanol\w*|castellano|es|esp|spa)\b/],
    ['pt', /\b(portugais\w*|portuguese|portugiesisch\w*|portoghes\w*|portugues\w*|pt|por)\b/], ['nl', /\b(neerlandais\w*|dutch|niederlandisch\w*|olandes\w*|nederlands\w*|nl)\b/],
    ['en', /\b(anglais\w*|english|englisch\w*|inglese|ingles\w*|engels\w*|en|eng|uk|us|usa|vo)\b/],
  ];
  const ASIE = { ja: 1, ko: 1, zh: 1, id: 1 };
  // La langue écrite par le vendeur ; sinon celle du nom de l'extension quand ce nom n'existe que dans une langue
  function langueTitre(titre, noms) {
    const t = ' ' + brut(titre).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    // « DE », « ES », « EN », « IT » sont aussi des mots courants (« coffret de… ») : comptés seulement en majuscules
    const maj = ' ' + String(titre || '').replace(/[^A-Za-z0-9]+/g, ' ').trim() + ' ';
    for (const [l, re] of LANGUES) {
      const m = re.exec(t);
      if (!m) continue;
      if (/^(de|es|en|it|us|por|pt|nl|vo|jp|cn|kr)$/.test(m[1]) && !new RegExp('\\b' + m[1].toUpperCase() + '\\b').test(maj)) {
        const m2 = re.exec(t.slice(m.index + m[0].length));
        if (!m2 || /^(de|es|en|it|us|por)$/.test(m2[1])) continue;
      }
      return l;
    }
    const p = plat(titre);
    const vues = Object.keys(noms || {}).filter(l => l !== 'en' && noms[l] && plat(noms[l]) !== plat(noms.en) && p.includes(plat(noms[l])));
    return vues.length === 1 ? vues[0] : null;
  }

  /* ---------- 2. Le type de boîte ---------- */
  // oui : le titre doit le dire ; non : ce qui montre une autre boîte. q : les mots cherchés sur eBay, par langue.
  const T_ETB = /\b(etb|elite trainer|trainer box elite|dresseur (?:d )?elite|dresseur elite|coffret dresseur|coffret elite|top trainer|trainer top|allenatore fuoriclasse|fuoriclasse|set allenatore|entrenador elite|elite entrenador|caja (?:de )?entrenador|treinador (?:de )?elite|elite dresseur)\b/;
  const T_DISPLAY = /\b(displays?|booster box|boosterbox|booster boxen|boite (?:de )?boosters?|boite (?:de )?36|box (?:da |de |di )?36|36 (?:er|boosters?|packs?|buste|bustine|sobres|pacchetti)|box 36|36er|caja (?:de )?(?:36|sobres)|box bustine|tray)\b/;
  const T_DEMI = /\b(18 (?:boosters?|packs?|buste|bustine|sobres|er)|18er|demi displays?|half (?:booster )?box|halbes display|mini display|small display|(?:display|box|boite) (?:de |da |di )?18|mezzo)\b/;
  const T_BUNDLE = /\b(bundles?|bundel|6 (?:boosters?|er booster|packs?|buste|bustine|sobres)|booster bundle|faisceau)\b/;
  const T_UPC = /\b(ultra premium|upc|super premium|spc)\b/;
  const T_BOOSTER = /\b(boosters?|bustin[ae]|buste|sobres?|booster ?packs?|pack (?:de )?booster|pacchett[oi])\b/;
  const T_BLISTER = /\b(blisters?|sleeved|sous blister|checklane|tripack|3 ?pack|tri pack|duo ?pack|hanger)\b/;
  const T_TIN = /\b(tins?|pokebox\w*|pokeball tin|boite metal\w*|tin box|lata|latas|blechdose|dose|scatola (?:da collezione )?(?:in )?metallo|mini ?tins?|minibox)\b/;
  const T_COFFRET = /\b(coffrets?|box|collections?|kollektion\w*|collezion\w*|coleccion\w*|caja|set|premium|figurine?s?|figuren?|classeur|binder|poster|raccoglitore|album|sammelalbum|carpeta|pins?)\b/;
  const T_BB = /\b(build (?:and )?battle|build|avant premiere|prerelease|pre release|preliminaire|kampf box|kit (?:d )?avant)\b/;
  const T_DECK = /\b(\w*decks?|mazzo|baraja|starter)\b/;
  const PAQUETS = /\b(\d{1,3}) ?(?:er )?(?:x )?(?:boosters?|boosterpacks?|packs?|buste|bustine|sobres|pacchetti|paquets)\b/g;
  const T_PC = /\b(pokemon center|pokemoncenter|center pokemon|centre pokemon|poke ?center|pc)\b/;
  const LETTRES = {
    etb: { fr: '(ETB, Elite Trainer, Dresseur)', de: '(ETB, Elite Trainer, Top-Trainer)', it: '(ETB, Elite Trainer, Allenatore)', es: '(ETB, Elite Trainer, Entrenador)', en: '(ETB, Elite Trainer)' },
    display: { fr: '(Display, Booster Box)', de: '(Display, Booster Box)', it: '(Display, Booster Box, Box 36)', es: '(Display, Booster Box, Caja)', en: '(Booster Box, Display)' },
    bundle: { fr: 'Bundle', de: 'Bundle', it: 'Bundle', es: 'Bundle', en: 'Bundle' },
    upc: { fr: '(Ultra Premium, UPC)', de: '(Ultra Premium, UPC)', it: '(Ultra Premium, UPC)', es: '(Ultra Premium, UPC)', en: '(Ultra Premium, UPC)' },
    booster: { fr: 'Booster', de: 'Booster', it: '(Booster, Bustina)', es: '(Booster, Sobre)', en: '(Booster, Pack)' },
    blister: { fr: 'Blister', de: 'Blister', it: 'Blister', es: 'Blister', en: 'Blister' },
    tin: { fr: '(Tin, Pokebox)', de: 'Tin', it: 'Tin', es: '(Tin, Lata)', en: 'Tin' },
    minitin: { fr: 'Mini (Tin, Pokebox)', de: 'Mini Tin', it: 'Mini Tin', es: 'Mini (Tin, Lata)', en: 'Mini Tin' },
    bb: { fr: '(Build Battle, Avant-première)', de: 'Build Battle', it: 'Build Battle', es: 'Build Battle', en: 'Build Battle' },
    deck: { fr: 'Deck', de: 'Deck', it: '(Deck, Mazzo)', es: '(Deck, Baraja)', en: 'Deck' },
    coffret: { fr: '', de: '', it: '', es: '', en: '' },
  };
  // Mots du nom anglais (Cardmarket) et ce que les vendeurs écrivent dans les autres langues
  const MOTS = [
    [/\bbinder\b/, /\b(binder|classeur|portfolio|album|sammelalbum|raccoglitore|carpeta|archivador)\b/, 'Binder'], [/\bposter\b/, /\bposter\b/, 'Poster'],
    [/\bsurprise box\b/, /\b(surprise|sorpresa|uberraschung\w*)\b/, 'Surprise'], [/\baccessory pouch\b/, /\b(pouch|pochette|trousse|tasche|astuccio|estuche|bolsa|accessor\w*|accessoire\w*|zubehor\w*)\b/, '(Pouch, Pochette)'],
    [/\bsuper premium\b/, /\b(super premium|spc)\b/, 'Super Premium'], [/\bultra premium\b/, /\b(ultra premium|upc)\b/, '(Ultra Premium, UPC)'], [/\b(premium )?figure\b/, /\b(figur\w*|statuina|statuetta)\b/, '(Figure, Figurine)'],
    [/\bpin\b/, /\b(pins?|spilla|spille|anstecker|badge)\b/, 'Pin'], [/\btech sticker\b/, /\b(stickers?|autocollants?|adesiv\w*|pegatinas?)\b/, 'Sticker'], [/\billustration\b/, /\b(illustration\w*|illustrazion\w*|ilustracion\w*)\b/, 'Illustration'],
    [/\btoolkit\b/, /\b(toolkit|boite outils|outils|werkzeug\w*|trainer kit)\b/, 'Toolkit'], [/\bcalendar\b/, /\b(calendar|calendrier|kalender|calendario|avent|advent\w*|avvento|adviento)\b/, '(Calendar, Calendrier)'],
    [/\bknock out\b/, /\b(knock ?out|k ?o)\b/, 'Knock Out'], [/\bcollector chest\b/, /\b(chest|valisette|mallette|koffer|valigetta|maletin)\b/, 'Chest'], [/\bstadium\b/, /\b(stadium|stade|stadion|stadio)\b/, 'Stadium'],
    [/\bepic\b/, /\bepi\w*\b/, 'Epic'], [/\bdeluxe\b/, /\bdeluxe\b/, 'Deluxe'], [/\btournament\b/, /\b(tournament|tournoi|turnier|torneo)\b/, 'Tournament'], [/\bpremium deck\b/, /\bdeck\b/, 'Deck'],
    [/\bspecial collection\b/, /\b(special\w*|spezial\w*|collection|kollektion|collezione|coleccion)\b/, ''], [/\bpremium collection\b/, /\bpremium\b/, 'Premium'],
    [/\bcostco\b/, /\bcostco\b/, 'Costco'], [/\bsam club\b/, /\bsam club\b/, 'Sam\'s Club'], [/\bbundle\b/, /\bbundle\b/, 'Bundle'], [/\benhanced\b/, /\benhanced\b/, 'Enhanced'],
    [/\btheme deck\b/, /\b(theme|thema\w*|tematico|tema|tematica)\b/, '(Theme, Thème)'], [/\bbattle deck\b/, /\b(battle|combat|kampf\w*|lotta|combate)\b/, 'Battle'], [/\bleague\b/, /\b(league|ligue|liga|lega)\b/, 'League'],
  ];
  const nombreDe = (n, mot) => { const m = new RegExp('(\\d+) (?:' + mot + ')').exec(n); return m ? +m[1] : 0; };

  // Extensions qui donnent aussi leur nom à toute la série (« Écarlate et Violet : Flammes Obsidiennes ») : ce nom seul ne dit rien
  const SERIES = new Set(['sv01', 'swsh1', 'sm1', 'xy1', 'bw1', 'me01', 'dp1', 'pl1', 'hgss1', 'ex1']);
  // Noms que les vendeurs emploient en plus des noms officiels
  const SURNOMS = {
    '30th': ['30th anniversary', '30th', '30 ans', '30e anniversaire', '30eme anniversaire', '30 eme', '30 anniversaire', '30 jahre', '30 anni', '30 anniversario', '30th anniversario', '30 anos', '30 aniversario', '30 celebration', '30c'],
    cel25: ['25th anniversary', '25 ans', '25e anniversaire', '25 anniversaire', '25 jahre', '25 anni', '25 anniversario', '25 aniversario', 'celebration'],
    'sv08.5': ['prismatic', 'prismatique', 'prismatische', 'prismatica', 'prismatiche'], 'swsh10.5': ['pokemon go'], 'sv03.5': ['mew 151'],
    'swsh3.5': ['champion path', 'champions path', 'voie du maitre'], 'sm115': ['hidden fates'], 'sv04.5': ['paldean fate', 'destinee paldea'],
  };
  // Codes imprimés sur les boîtes : EV8.5 (français), SV08.5 (anglais, italien), KP8.5 (allemand), EP8.5 (espagnol), ME02, EB12…
  const CODE = /\b(sv|ev|kp|ep|me|mee|eb|swsh|sm|sl)\s?0?(\d{1,2})(?:\s(5))?\b/g;
  const FAMILLE = { sv: 'sv', ev: 'sv', kp: 'sv', ep: 'sv', me: 'me', eb: 'swsh', swsh: 'swsh', sm: 'sm', sl: 'sm' };
  function codesDe(t) {
    const out = [];
    for (const m of t.matchAll(CODE)) if (FAMILLE[m[1]]) out.push(FAMILLE[m[1]] + '|' + (+m[2]) + (m[3] ? '.5' : ''));
    return out;
  }
  const codeSet = id => { const m = /^(sv|me|swsh|sm)0?(\d{1,2})(\.5|5)?[a-z]?$/.exec(id || ''); return m ? m[1] + '|' + (+m[2]) + (m[3] ? '.5' : '') : ''; };

  /* Tout ce qui sert à lire les titres, préparé une fois : extensions (tous les noms) et Pokémon (tous les noms).
     sets : [{id, date, name:{en,fr…}}], pokemon : Map(nom anglais simplifié → [noms dans les autres langues]) */
  function preparer(sets, pokemon) {
    const S = [];
    for (const st of sets) {
      if (!st.name || !st.name.en || st.x || /promo|energy|mcdonald|trainer gallery|galarian gallery|shiny vault|classic collection|futsal|first battle/i.test(st.name.en)) continue;
      const noms = [...new Set(Object.values(st.name).filter(v => /[a-z0-9]/i.test(v)).map(plat))].filter(n => n.trim().length > 2);
      const plus = (SURNOMS[st.id] || []).map(plat);
      S.push({ id: st.id, date: st.date || '', name: st.name, noms, tous: [...new Set([...noms, ...plus])], code: codeSet(st.id) });
    }
    return { sets: S, parId: new Map(S.map(s => [s.id, s])), pokemon, series: S.filter(s => SERIES.has(s.id)).flatMap(s => s.noms) };
  }

  // Noms de chaque Pokémon dans les 6 langues d'Europe, lus dans la base de cartes : le nom le plus fréquent de ses cartes
  function especes(cartes) {
    const L = ['en', 'fr', 'de', 'it', 'es', 'pt'], par = new Map(), M = new Map();
    for (const c of cartes) {
      if (!c.dex || !c.n) continue;
      let m = par.get(c.dex); if (!m) par.set(c.dex, m = {});
      for (const l of L) if (c.n[l]) { const v = c.n[l].replace(/[\s-]+(ex|gx|v|vmax|vstar|v-union|break|lv\.? ?x|legend|star|prime|☆|δ)$/i, ''), t = m[l] || (m[l] = new Map()); t.set(v, (t.get(v) || 0) + 1); }
    }
    for (const m of par.values()) {
      const a = {};
      for (const l of L) { let b = '', n = 0; for (const [v, k] of m[l] || []) if (k > n || k === n && v.length < b.length) { b = v; n = k; } if (b) a[l] = b; }
      if (!a.en) continue;
      const v = [...new Set(Object.values(a).map(plat))]; v.affiche = a;
      const k = plat(a.en).trim(); if (k.length > 2 && !M.has(k)) M.set(k, v);
    }
    return M;
  }

  // Ce que le titre doit contenir pour ce produit (nom Cardmarket en anglais + son extension)
  function exigences(x, setId, base) {
    const st = base.parId.get(setId) || null;
    let n = plat(x.name);
    if (st) { const en = plat(st.name.en); const i = n.indexOf(en); if (i >= 0) n = n.slice(0, i) + ' ' + n.slice(i + en.length); }
    n = n.replace(/ +/g, ' ');
    const N = plat(x.name);
    let type = 'coffret';
    if (/\belite trainer box\b/.test(N)) type = 'etb';
    else if (/\b(ultra premium|super premium)\b/.test(N)) type = 'upc';
    else if (/\bbuild battle\b/.test(N)) type = 'bb';
    else if (/\bmini tin\b/.test(N)) type = 'minitin';
    else if (/\btin\b/.test(N)) type = 'tin';
    else if (/\bblister\b/.test(N)) type = 'blister';
    else if (/\bsleeved booster\b/.test(N)) type = 'blister';
    else if (/\bbooster bundle\b/.test(N)) type = 'bundle';
    else if (/\bbooster box\b/.test(N)) type = /\b18 booster/.test(N) ? 'demi' : 'display';
    else if (/\bbooster\b/.test(N)) type = 'booster';
    else if (/\bdeck\b/.test(N) && !/\bcollection\b/.test(N)) type = 'deck';
    const carton = /\b(case|display)\b/.test(n) && type !== 'display' && type !== 'demi' || /\bcase\b/.test(n);
    const mots = [], q = [];
    for (const [en, re, cherche] of MOTS) if (en.test(n) && !(type === 'upc' && /premium/.test(en.source)) && !(type === 'bundle' && /bundle/.test(en.source)) && !(type === 'bb' && !/stadium/.test(en.source))) {
      if (/^\\bpremium collection/.test(en.source) && /\b(poster|figure|super premium|ultra premium)\b/.test(n)) continue;
      mots.push(re); if (cherche) q.push(cherche);
    }
    // Pokémon du nom : dans n'importe quelle langue
    const pk = [];
    if (base.pokemon) {
      const lus = n.trim().split(' ');
      for (let i = 0; i < lus.length; i++) for (const k of [lus.slice(i, i + 2).join(' '), lus[i]]) {
        const v = base.pokemon.get(k);
        if (v) { pk.push(v); if (k.includes(' ')) i++; break; }
      }
    }
    const mega = /\bmega\b/.test(n), ex = /\bex\b/.test(n);
    return { x, st, setId, type, carton, mots, q, pk, mega, ex, pc: /\bpokemon center\b/.test(N), nb: nombreDe(n, 'pack|booster|card'), serie: st && SERIES.has(st.id), asie: !!x.asia };
  }

  // Le titre parle-t-il bien de cette boîte ? Renvoie null, ou { langue }
  function lire(titre, E, base) {
    const t = plat(titre), t2 = ' ' + brut(titre).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    for (const re of REFUS) if (re.test(t2)) return null;
    // « Lot de 6 boosters » est le nom français du bundle : ce n'est pas un lot de plusieurs bundles
    if (!E.carton && LOT.test(E.type === 'bundle' ? t2.replace(/ lot (?:de )?6 boosters? /, ' ') : t2)) return null;
    if (/(?<!\d)\+/.test(titre || '')) return null; // « ETB + figurine » : plus d'un produit pour ce prix
    const langue = langueTitre(titre, E.st && E.st.name);
    if (!E.asie && ASIE[langue]) return null;
    if (E.pc !== T_PC.test(t2)) return null;
    // Extension : un de ses noms, et aucune autre
    if (E.st) {
      const codes = codesDe(t2), code = E.st.code;
      if (codes.length && code && !codes.includes(code)) return null;
      let reste = t, vu = false;
      if (E.st.id === 'sv03.5') { vu = / 151 /.test(t); reste = t.replace(/ 151 /g, ' '); }
      else for (const nom of [...E.st.tous].sort((a, b) => b.length - a.length)) if (reste.includes(nom)) { vu = true; reste = reste.split(nom).join(' '); }
      // Un nom plus long d'une autre extension qui contient le nôtre (« Prismatic Evolutions » pour « Evolutions »)
      for (const s of base.sets) if (s !== E.st) for (const nom of s.tous) if (nom.length > 5 && t.includes(nom) && E.st.noms.some(m => nom !== m && nom.includes(m))) return null;
      if (!vu && !(code && codes.includes(code) && !/\.5$/.test(code.replace(/^sv\|10\.5$/, '')))) { if (!(code && codes.includes(code) && E.st.id !== 'sv10.5b' && E.st.id !== 'sv10.5w')) return null; }
      for (const nom of base.series) reste = reste.split(nom).join('  '); // « Mega Evolution » écrit devant le nom de l'extension
      const recent = E.st.date > '2011';
      for (const s of base.sets) if (s !== E.st && !SERIES.has(s.id) && !(recent && s.date < '2011') && !(E.st.id === '30th' && s.id === 'cel25')) for (const nom of s.tous) if (nom.length > 5 && reste.includes(nom) && !E.st.noms.includes(nom)) return null;
      if (E.serie && !codes.includes(code) && / (promo|coffret premium) /.test(t)) return null;
    }
    // Type de boîte
    const etb = T_ETB.test(t2), dis = T_DISPLAY.test(t2), demi = T_DEMI.test(t2), bun = T_BUNDLE.test(t2), upc = T_UPC.test(t2), bli = T_BLISTER.test(t2), tin = T_TIN.test(t2), bb = T_BB.test(t2), deck = T_DECK.test(t2);
    if (E.type === 'etb') { if (!etb || dis && !/\bbox\b/.test(t2) || demi || bun || upc || bli || tin || bb) return null; if (/\bplus\b/.test(t2) !== /\bplus\b/.test(plat(E.x.name))) return null; }
    else if (E.type === 'display') {
      if (!dis || demi || etb || bun || upc || bli || tin || bb || deck || /\b(portfolio|classeur|binder|mini|figur\w*|vide)\b/.test(t2)) return null;
      if (/\benhanced\b/.test(t2) !== /\benhanced\b/.test(plat(E.x.name))) return null;
      if ([...t2.matchAll(PAQUETS)].some(m => +m[1] !== 36)) return null; // 18, 20, 24 boosters : un autre format
    }
    else if (E.type === 'demi') { if (!demi || etb || bun || upc || bli || tin || bb) return null; }
    else if (E.type === 'bundle') { if (!bun || etb || upc || bli || tin || bb || deck || /\b36\b/.test(t2) || demi) return null; if (dis && !/\b(boite|box)\b/.test(t2)) return null; }
    else if (E.type === 'upc') { if (!upc) return null; }
    else if (E.type === 'booster') { if (!T_BOOSTER.test(t2) || etb || dis || demi || bun || upc || bli || tin || bb || deck || /\b(box|boite|coffret|collection|carte|card|holo|artset|art set|set (?:de |of )?4)\b/.test(t2)) return null; }
    else if (E.type === 'blister') { if (!bli || etb || dis || bun || upc || tin || bb) return null; }
    else if (E.type === 'minitin') { if (!/\bmini\b/.test(t2) || !tin || etb || dis && !E.carton || upc || bb) return null; }
    else if (E.type === 'tin') { if (!tin || /\bmini\b/.test(t2) || etb || dis || upc || bb) return null; }
    else if (E.type === 'bb') { if (!bb || etb || upc || tin || dis && !E.carton) return null; }
    else if (E.type === 'deck') { if (!deck || etb || dis || upc || tin) return null; }
    else if (!T_COFFRET.test(t2) || etb || dis || upc || bli || tin || bb) return null;
    for (const re of E.mots) if (!re.test(t2)) return null;
    for (const noms of E.pk) if (!noms.some(n => t.includes(n))) return null;
    if (E.pk.length && E.mega && !/\b(mega|m|me ?0?\d)\b/.test(t2)) return null;
    // Deux versions de la même boîte (« Méga-Lucario » et « Méga-Gardevoir ») : l'autre Pokémon dans le titre = pas celle-ci
    return { langue };
  }

  /* Un prix trop bas pour être cette boîte (la cote est celle de Cardmarket, en euros). Une display de 18 boosters coûte la moitié
     d'une display de 36, et le vendeur ne l'écrit pas toujours : sans le nombre dans le titre, on demande un prix plus proche. */
  function plausible(E, titre, prix, cote) {
    if (!(cote > 0) || !(prix > 0)) return prix > 0;
    const sur = E.type !== 'display' || /\b(36|216)\b/.test(titre);
    return prix >= cote * (sur ? .42 : .66) && prix <= cote * 4 + 15;
  }

  /* La recherche à envoyer à eBay (100 caractères au plus) : « (nom anglais, nom local) (type, type) » */
  const SITE_LANGUE = { fr: 'fr', befr: 'fr', be: 'fr', de: 'de', at: 'de', ch: 'de', it: 'it', es: 'es' };
  function requete(E, site) {
    const lg = SITE_LANGUE[site] || 'en', st = E.st;
    const net = s => s.replace(/[:()]/g, ' ').replace(/[ᵉ°º]\.?/g, 'e').replace(/&/g, ' ').replace(/\s+/g, ' ').trim();
    const ou = l => { const u = [...new Set(l.filter(Boolean))]; return u.length > 1 ? `(${u.join(', ')})` : u[0] || ''; };
    let noms = [];
    if (st) noms = st.id === 'sv03.5' ? ['151'] : st.id === '30th' ? ['30th', { fr: '30 ans', de: '30 Jahre', it: '30 anni', es: '30 aniversario' }[lg]] : [net(st.name.en), net(st.name[lg] || '')];
    const type = E.pc ? 'Pokemon Center' : (LETTRES[E.type === 'demi' ? 'display' : E.type] || LETTRES.coffret)[lg];
    const pk = E.pk.map(v => ou([v.affiche && v.affiche.en, v.affiche && v.affiche[lg]]));
    const libre = !st && !pk.length ? net(E.x.name) : '';
    const bouts = [st && st.id === 'sv03.5' || !st || SERIES.has(st.id) ? 'Pokemon' : '', ou(noms), libre, ...pk, ...(E.type === 'coffret' || E.type === 'deck' ? E.q : []), libre ? '' : type].filter(Boolean);
    let q = bouts.join(' ');
    if (q.length > 100) q = [ou([noms[0]]), ...pk, ...(E.type === 'coffret' ? E.q : []), type].filter(Boolean).join(' ');
    return q.slice(0, 100);
  }

  G.CallItTitres = { plat, especes, preparer, exigences, lire, plausible, requete, langueTitre };
  if (typeof render !== 'function') return;

  /* ---------- 4. Dans l'appli : les prix côte à côte ---------- */
  // Dans l'Union européenne, on regarde les vendeurs des autres pays (ni douane ni taxe en plus) ; ailleurs, ceux du pays
  const UE = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT MC NL PL PT RO SK SI ES SE'.split(' '));
  const marches = () => { const c = S.country, ici = (COUNTRY[c] || COUNTRY.FR).ebay; return [...new Set([ici, ...(UE.has(c) ? ['fr', 'de', 'it', 'es'] : c === 'CA' ? ['com'] : [])])].slice(0, 5); };
  const vendDepuis = pays => !pays || (UE.has(S.country) ? UE.has(pays) : pays === S.country || S.country === 'CA' && pays === 'US');
  let BASE = null; const base = () => BASE || (BASE = preparer(DB.sets.filter(s => s.reg === 'en'), especes(CARDS)));
  // « 151 » : nom trop court pour sealSet() (app.js), qui le laisse sans extension
  const extension = x => (/^151\b/.test(x.name) ? DB.sets.find(s => s.id === 'sv03.5') || null : sealSet(x));
  const nom = x => sealNom(/^151\b/.test(x.name) ? { ...x, set: extension(x) } : x);
  const maj = s => s.replace(/^./, c => c.toUpperCase());

  const lus = new Map(); // réponses eBay de la visite : { produit et pays → promesse }
  function lireEbay(x, E) {
    const p = new URLSearchParams({ p: S.country }); for (const m of marches()) { p.append('m', m); p.append('q', requete(E, m)); }
    const k = String(p); if (lus.has(k)) return lus.get(k);
    const r = Promise.race([fetch(SHARE_API + '/api/ebay/scelle?' + p).then(r => (r.ok ? r.json() : null)).catch(() => null), new Promise(f => setTimeout(f, 9000, null))]).then(d => { if (!d) lus.delete(k); return d; });
    lus.set(k, r); return r;
  }
  /* Trois annonces au plus, de vendeurs différents : la moins chère, la moins chère dans ma langue, puis la suivante.
     Prix livré quand eBay donne la livraison vers mon pays ; sinon elle est comptée 6 € pour comparer, et c'est écrit.
     Petit écran : deux annonces, pour garder le produit bien visible au-dessus. */
  const PLACES = () => (innerHeight < 720 ? 2 : 3);
  function offres(d, E, cote) {
    const vus = new Set(), l = [];
    for (const s of (d && d.sites) || []) for (const a of s.annonces) {
      if (vus.has(a.id)) continue; vus.add(a.id); if (!vendDepuis(a.pays)) continue;
      const lu = lire(a.t, E, base()), prix = lu && enEur(a.p, a.d); if (!lu || !plausible(E, a.t, prix, cote)) continue;
      const av = a.av; if (av && (av.n >= 10 && av.pc < 95 || av.n < 3 && prix < cote * .7)) continue; // vendeur mal noté, ou tout nouveau et trop beau pour être vrai
      l.push({ site: s.site, langue: lu.langue, prix: prix + (a.l == null ? 0 : enEur(a.l, a.d)), livre: a.l != null, pro: a.pro, av, v: a.v, u: a.u });
    }
    const rang = o => o.prix + (o.livre ? 0 : 6), pris = []; l.sort((a, b) => rang(a) - rang(b));
    const prendre = o => { if (o && pris.length < PLACES() && !pris.some(y => y === o || y.v && y.v === o.v)) pris.push(o); };
    prendre(l[0]); prendre(l.find(o => o.langue === S.nameLang)); l.forEach(prendre); return pris;
  }

  function lignes(x, d, E) {
    const cote = sPrice(x) || 0, l = offres(d, E, cote).map(o => {
      const lien = ebayLink(o.u), dom = o.site === 'befr' ? 'be' : o.site, note = o.av && o.av.n >= 10 ? '★ ' + (Math.round(o.av.pc * 10) / 10).toLocaleString(LOCALE) + ' %' : '';
      return { nom: o.site === marches()[0] ? 'eBay' : 'eBay.' + dom, sous: [o.langue && LANG[o.langue] ? tr(LANG[o.langue].name) : '', o.pro ? tr('vendeur pro') : note, o.livre ? '' : tr('hors port')], prix: o.prix, sur: o.livre, lien };
    });
    // aucune annonce sûre : la recherche eBay, sans prix
    if (!l.length) { const m = marches()[0]; l.push({ nom: 'eBay', sous: [], voir: tr('Voir les annonces'), lien: ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(requete(E, m))}&LH_BIN=1`) }); }
    // Cardmarket : l'offre la moins chère du guide de prix du jour ; loin sous le prix moyen, c'est rarement la même boîte en bon état
    const t = x.trend > COTE.ARTEFACT ? x.trend : 0, bas = x.low && x.low >= t * .6;
    l.push({ nom: 'Cardmarket', sous: bas || t ? [bas ? '' : tr('prix moyen'), x.asia ? '' : tr('toutes langues'), tr('hors port')] : [], prix: bas ? x.low : t || null, des: bas, moyen: !bas, voir: tr('Voir les offres'), lien: { url: `https://www.cardmarket.com/${UI}/Pokemon/Products?idProduct=${x.id}`, partner: false } });
    // Amazon : seulement les produits encore vendus neufs partout
    const st = extension(x), date = (st && st.date) || x.added || '', am = date > new Date(Date.now() - 3 * 31557600000).toISOString().slice(0, 10) && window.CallItRevenus ? CallItRevenus.shopLink('amazon', 'Pokémon ' + nom(x)) : null;
    if (am) l.push({ nom: 'Amazon', sous: [], voir: tr('Voir le prix'), lien: am });
    l.sort((a, b) => (a.prix || 1e9) - (b.prix || 1e9)); // à prix égal, eBay reste devant (tri stable)
    // « le moins cher » : seulement si c'est certain (livraison comprise, et sous les prix sans livraison des autres)
    const p = l.filter(o => o.prix); if (p.length > 1 && p[0].sur && !p.some(o => o.moyen) && p[0].prix < p[1].prix) p[0].top = 1;
    return l;
  }
  const ligne = o => `<a class="oa-l" href="${esc(o.lien.url)}" target="_blank" rel="noopener${o.lien.partner ? ' sponsored' : ''}"><span class="oa-q"><b>${esc(o.nom)}</b><span>${esc(maj(o.sous.filter(Boolean).join(', ')))}</span></span>
    <span class="oa-p"><b class="${o.prix ? 'num' : 'oa-voir'}${o.top ? ' gain' : ''}">${o.prix ? (o.des ? F('dès {0}', eur(o.prix)) : eur(o.prix)) : esc(o.voir)}</b>${o.top ? `<span class="sr">${esc(tr('Le moins cher'))}</span>` : ''}<span>${esc(tr(o.lien.partner ? 'Lien partenaire' : 'Lien sans commission'))}</span></span></a>`;
  const vide = n => Array.from({ length: n }, () => '<div class="oa-l oa-vide" aria-hidden="true"><span class="oa-q"><b></b><span></span></span><span class="oa-p"><b></b><span></span></span></div>').join('');

  /* Le bloc : bloc(x) rend tout de suite la place des lignes, remplir(el, x, faire) y met les prix dès qu'eBay a répondu.
     faire(f) : laisse l'écran accompagner le changement de hauteur s'il y en a un. */
  window.CallItOuAcheter = {
    nom,
    bloc: x => `<section class="oa"><div class="oa-h"><h3>${esc(tr('Où l’acheter'))}</h3><span class="sub">${esc(tr('Port compris'))}</span></div><div class="oa-ls" aria-busy="true">${vide(x.added > '2015' ? PLACES() + 2 : 3)}</div></section>`,
    async remplir(el, x, faire) {
      const st = extension(x), E = exigences({ id: x.id, name: x.name, cat: x.cat.replace('Pokémon ', ''), asia: x.asia }, st && st.id, base()), d = await lireEbay(x, E), z = el.querySelector('.oa-ls');
      if (!z || !el.isConnected) return; const l = lignes(x, d, E);
      (faire || (f => f()))(() => { z.innerHTML = l.map(ligne).join(''); z.removeAttribute('aria-busy'); });
    },
  };
})(globalThis);
