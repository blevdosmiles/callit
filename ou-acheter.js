/* CallIt! · « Où l'acheter » (demandé par Jérémie le 04/12/2026, codé le 23/12/2026) : pour un produit scellé, les prix demandés
   en ce moment par plusieurs vendeurs, côte à côte. Montré sur la fiche produit de la Boutique 3D (boutique-3d.js).
   - Tous les prix sont écrits de la même façon, comme sur le site du vendeur et comme la cote : le prix de la boîte, puis le port
     à côté (Jérémie, 23/12/2026 : « Je comprends pas tes prix », le port était compris chez certains et pas chez d'autres).
   - eBay : plusieurs pays à la fois (cloudflare/ebay.js, /api/ebay/scelle). Le nom du produit ne suffit pas : boîtes en plastique, displays de 18, cartons de 6, autre extension
     sortent dans la même recherche. Chaque titre est donc relu ici, et une annonce douteuse n'est pas montrée.
   - Cardmarket : son guide de prix public (prix le plus bas, sinon prix moyen), sans livraison.
   - En dessous, une ligne discrète : la recherche Amazon et Google du même produit. Jérémie, 23/12/2026 : « On met juste les
     boutiques qui partagent leur prix » ; celles qui ne le donnent pas ne sont donc pas dans le comparatif.
   Règles de Jérémie : l'ordre ne dépend jamais d'une commission ; un lien partenaire est signalé ; les vendeurs eBay mis en avant
   ont 98 % d'avis positifs et 50 avis au moins (26/11/2026). Aucun prix inventé : sans prix, c'est écrit.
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
    /\b(codes?|online code|tcg live|ptcgo|digital\w*|email|psa|bgs|cgc|pca|beckett|graded|gradee?s?|single card|carte seule|mep ?\d+|svp ?\d+|swsh ?\d{3})\b/,
    // Pochettes de l'ETB vendues seules ; carte tirée d'un booster
    /(?<!\d )\b(sleeves|kartenhullen|hullen)\b|\b(sorti[es]? (?:de |du |d )?(?:booster|display|etb|coffret)|pack fresh|fresh pull\w*|frisch (?:aus|gezogen)|booster frisch|pulled|sbustat[ao])\b/,
    // Déjà ouvert, regroupements au hasard, faux
    /\b(ouvert|opened|geoffnet|aperto|abierto|unsealed|non scelle|mystery|mystere|surprise pack|random|aleatoire|zufall\w*|casuale|repack\w*|custom|proxy|orica|fan ?made|replica|fake|handmade|fait main|sticker only|magnet|porte cle|keychain|schlusselanhanger|figurine seule|break|live|ouverture|opening|apertura|sbustament\w*|rip (?:n |and |e )?ship)\b/,
    // Boîte abîmée, ou réserve écrite dans le titre
    /\b(abime\w*|enfonce\w*|dechir\w*|ecrase\w*|accroc|trou|defaut|defect\w*|defekt\w*|damaged?|dented|bent|wrinkled|crease\w*|hole|torn|tears?|ripped|imperf\w*|cornee?s?|pliee?s?|rayee?s?|rayures?|beschadigt|beschadigung|schaden|riss|dellen|eingedruckt|druckstelle\w*|mangel|b ware|danneggiat\w*|difett\w*|rovinat\w*|ammaccat\w*|strapp\w*|dano|danad[ao]|abollad\w*|rasgad\w*|desgarr\w*|lire|read|lesen|leggere)\b/,
    // Un autre jeu de cartes
    /\b(magic|mtg|yu ?gi ?oh|one piece|lorcana|harry potter|digimon|dragon ball|naruto|topps|panini|star wars|flesh and blood|metazoo|weiss schwarz|vanguard|riftbound|gundam)\b/,
    // À venir chercher sur place ; booster pesé pour deviner ce qu'il y a dedans
    /\b(main propre|nur abholung|nur selbstabhol\w*|selbstabholer|solo ritiro|ritiro a mano|consegna a mano|pick ?up only|collection only|recogida en mano|heavy|light (?:pack|booster)|(?:very|super) hot|hot pack|weighed|gewogen|pesat[ao]|pesado)\b/,
    // Choix à faire dans l'annonce : le prix écrit n'est pas forcément celui de cette boîte
    /\b(ou|oder|au choix|a choisir|choix|choose|pick|select\w*|auswahl|wahl|wahlen|a scelta|scegli|scelta|elegir|eleccion|a elegir|selection|different\w*|diverse|verschiedene|varie|varios|misto|mix|sortiert|assort\w*|variant\w*|each|par unite|per piece)\b/,
  ];
  // Une carte promo vendue seule ; seul un blister l'écrit pour dire ce qu'il contient
  const PROMO = /\b(promos?|promokarten?)\b/;
  // Booster de 3 cartes, vendu sous le nom de l'extension : pas le booster de 10
  const TROIS = /\b(pack loisirs?|fun ?packs?|echantillon|3 (?:cartes?|cards?|karten|carte|cartas))\b/;
  // Plusieurs exemplaires vendus ensemble
  const LOT = /\b(lots?|lote|lotto|konvolut|sammlung|bundle of|set of|paket|case|carton|karton|cartone|caisse|sealed case|master case)\b|\b(x ?(?:[2-9]|[1-9]\d) ?x?|(?:[2-9]|[1-9]\d) ?x)\b|(?<!\d )\b[2-9] (?:displays?|etbs?|coffrets?|boxe?s?|top trainer|elite trainer|bundles?|upcs?|tins?)\b/;
  const LANGUES = [
    ['ja', /\b(japonais\w*|japanese|japanisch\w*|giapponese|japones\w*|jap|jpn|jp|japan|japon)\b/], ['ko', /\b(coreen\w*|korean\w*|koreanisch\w*|corean\w*|kor|kr|korea)\b/],
    ['zh', /\b(chinois\w*|chinese\w*|chinesisch\w*|cinese|chino|chn|cn|chs|cht|simplified|traditional|simplifie|taiwan\w*|hong kong)\b/], ['id', /\b(indonesi\w*|thai\w*|malais\w*|filipin\w*)\b/],
    ['fr', /\b(francais\w*|french|franzosisch\w*|francese|frances\w*|fr|fra|vf)\b/], ['de', /\b(allemand\w*|german|deutsch\w*|tedesc\w*|aleman\w*|de|deu|ger)\b/],
    ['it', /\b(italien\w*|italian\w*|italienisch\w*|it|ita)\b/], ['es', /\b(espagnol\w*|spanish|spanisch\w*|spagnol\w*|espanol\w*|castellano|es|esp|spa)\b/],
    ['pt', /\b(portugais\w*|portuguese|portugiesisch\w*|portoghes\w*|portugues\w*|pt|por)\b/], ['nl', /\b(neerlandais\w*|dutch|niederlandisch\w*|olandes\w*|nederlands\w*|nl)\b/],
    ['en', /\b(anglais\w*|english|englisch\w*|inglese|ingles\w*|engels\w*|en|eng|uk|us|usa|vo)\b/],
  ];
  const ASIE = { ja: 1, ko: 1, zh: 1, id: 1 };
  const EN_MAJ = {}; const enMaj = m => EN_MAJ[m] || (EN_MAJ[m] = new RegExp('\\b' + m.toUpperCase() + '\\b'));
  // La langue écrite par le vendeur ; sinon celle du nom de l'extension quand ce nom n'existe que dans une langue. Les gros vendeurs
  // font traduire leurs titres pour chaque pays : « Règne Delta » vendu depuis la Lituanie est souvent la boîte anglaise.
  const PARLE = { fr: 'FR BE LU CH MC', de: 'DE AT CH LU LI', it: 'IT CH SM', es: 'ES MX', pt: 'PT BR' };
  function langueTitre(titre, noms, pays) {
    const t = ' ' + brut(titre).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    // « DE », « ES », « EN », « IT » sont aussi des mots courants (« coffret de… ») : comptés seulement en majuscules
    const maj = ' ' + String(titre || '').replace(/[^A-Za-z0-9]+/g, ' ').trim() + ' ';
    for (const [l, re] of LANGUES) {
      const m = re.exec(t);
      if (!m) continue;
      if (/^(de|es|en|it|us|por|pt|nl|vo|jp|cn|kr)$/.test(m[1]) && !enMaj(m[1]).test(maj)) {
        const m2 = re.exec(t.slice(m.index + m[0].length));
        if (!m2 || /^(de|es|en|it|us|por)$/.test(m2[1])) continue;
      }
      return l;
    }
    const p = plat(titre);
    const vues = Object.keys(noms || {}).filter(l => l !== 'en' && noms[l] && plat(noms[l]) !== plat(noms.en) && p.includes(plat(noms[l])));
    return vues.length === 1 && (!pays || !PARLE[vues[0]] || PARLE[vues[0]].includes(pays)) ? vues[0] : null;
  }

  /* ---------- 2. Le type de boîte ---------- */
  // oui : le titre doit le dire ; non : ce qui montre une autre boîte. q : les mots cherchés sur eBay, par langue.
  const T_ETB = /\b(etb|elite trainer|trainer box elite|dresseur (?:d )?elite|dresseur elite|coffret dresseur|coffret elite|top trainer|trainer top|allenatore fuoriclasse|fuoriclasse|set allenatore|entrenador elite|elite entrenador|caja (?:de )?entrenador|treinador (?:de )?elite|elite dresseur)\b/;
  const T_DISPLAY = /\b(displays?|booster box|boosterbox|booster boxen|boite (?:de )?boosters?|boite (?:de )?36|box (?:da |de |di )?36|36 (?:er|boosters?|packs?|buste|bustine|sobres|pacchetti)|box 36|36er|caja (?:de )?(?:36|sobres)|box bustine|tray)\b/;
  const T_DEMI = /\b(18 (?:boosters?|packs?|buste|bustine|sobres|er)|18er|demi displays?|half (?:booster )?box|halbes display|mini display|small display|(?:display|box|boite) (?:de |da |di )?18|mezzo)\b/;
  const T_BUNDLE = /\b(bundles?|bundel|6 (?:boosters?|er booster|packs?|buste|bustine|sobres)|booster bundle|faisceau)\b/;
  const T_UPC = /\b(ultra premium|upc|super premium|spc)\b/;
  const T_BOOSTER = /\b(boosters?|bustin[ae]|buste|sobres?|booster ?packs?|pack (?:de )?booster|pacchett[oi])\b/;
  const T_BLISTER = /\b(blisters?|sleeved|sous blister|checklane|manicott[oi]|manica|tripack|3 ?pack|tri pack|duo ?pack|hanger)\b/;
  const T_TIN = /\b(tins?|pokebox\w*|pokeball tin|boite metal\w*|tin box|lata|latas|blechdose|dose|scatola (?:da collezione )?(?:in )?metallo|mini ?tins?|minibox)\b/;
  const T_COFFRET = /\b(coffrets?|boites?|box|collections?|kollektion\w*|collezion\w*|coleccion\w*|caja|set|premium|figurine?s?|figuren?|classeur|binder|poster|raccoglitore|album|sammelalbum|carpeta|pins?)\b/;
  const T_BB = /\b(build (?:and )?battle|build|avant premiere|prerelease|pre release|preliminaire|kampf box|kit (?:d )?avant)\b/;
  const T_DECK = /\b(\w*decks?|mazzo|baraja|starter)\b/;
  const PAQUETS = /\b(\d{1,3}) ?(?:er )?(?:x )?(?:boosters?|boosterpacks?|packs?|buste|bustine|sobres|pacchetti|paquets)\b(?! (?:box|boxen|display|bundle)\b)/g;
  const T_PC = /\b(pokemon center|pokemoncenter|center pokemon|centre pokemon|poke ?center|pc)\b/;
  const LETTRES = {
    etb: { fr: '(ETB, Elite Trainer, Dresseur)', de: '(ETB, Elite Trainer, Top-Trainer)', it: '(ETB, Elite Trainer, Allenatore)', es: '(ETB, Elite Trainer, Entrenador)', en: '(ETB, Elite Trainer)' },
    display: { fr: '(Display, Booster Box)', de: '(Display, Booster Box)', it: '(Display, Booster Box, Box 36)', es: '(Display, Booster Box, Caja)', en: '(Booster Box, Display)' },
    bundle: { fr: 'Bundle', de: 'Bundle', it: 'Bundle', es: 'Bundle', en: 'Bundle' },
    upc: { fr: '(Ultra Premium, UPC)', de: '(Ultra Premium, UPC)', it: '(Ultra Premium, UPC)', es: '(Ultra Premium, UPC)', en: '(Ultra Premium, UPC)' },
    booster: { fr: 'Booster', de: 'Booster', it: '(Booster, Bustina)', es: '(Booster, Sobre)', en: '(Booster, Pack)' },
    blister: { fr: '(Blister, Tripack)', de: '(Blister, Tripack)', it: '(Blister, Tripack)', es: 'Blister', en: 'Blister' },
    pochette: { fr: 'Blister', de: '(Sleeved, Blister)', it: '(Sleeved, Blister)', es: '(Sleeved, Blister)', en: 'Sleeved' },
    tin: { fr: '(Tin, Pokebox)', de: 'Tin', it: 'Tin', es: '(Tin, Lata)', en: 'Tin' },
    minitin: { fr: 'Mini (Tin, Pokebox)', de: 'Mini Tin', it: 'Mini Tin', es: 'Mini (Tin, Lata)', en: 'Mini Tin' },
    bb: { fr: '(Build Battle, Avant-première)', de: 'Build Battle', it: 'Build Battle', es: 'Build Battle', en: 'Build Battle' },
    deck: { fr: 'Deck', de: 'Deck', it: '(Deck, Mazzo)', es: '(Deck, Baraja)', en: 'Deck' },
    coffret: { fr: '(Coffret, Boite, Collection)', de: '(Box, Kollektion, Collection)', it: '(Box, Collezione, Collection)', es: '(Caja, Box, Coleccion)', en: '(Box, Collection)' },
  };
  // Mots du nom anglais (Cardmarket) et ce que les vendeurs écrivent dans les autres langues
  const MOTS = [
    [/\bbinder\b/, /\b(binder|classeur|portfolio|album|sammelalbum|raccoglitore|carpeta|archivador)\b/, { fr: '(Binder, Classeur)', de: '(Binder, Sammelalbum)', it: '(Binder, Raccoglitore)', es: '(Binder, Archivador)', en: 'Binder' }], [/\bposter\b/, /\bposter\b/, 'Poster'],
    [/\bsurprise box\b/, /\b(surprise|sorpresa|uberraschung\w*)\b/, 'Surprise'], [/\baccessory pouch\b/, /\b(pouch|pochette|trousse|tasche|astuccio|estuche|bolsa|accessor\w*|accessoire\w*|zubehor\w*)\b/, '(Pouch, Pochette)'],
    [/\bsuper premium\b/, /\b(super premium|spc)\b/, 'Super Premium'], [/\bultra premium\b/, /\b(ultra premium|upc)\b/, '(Ultra Premium, UPC)'], [/\b(premium )?figure\b/, /\b(figur\w*|statuina|statuetta)\b/, '(Figure, Figurine)'],
    [/\bpin\b/, /\b(pins?|spilla|spille|anstecker|badge)\b/, 'Pin'], [/\btech sticker\b/, /\b(stickers?|autocollants?|adesiv\w*|pegatinas?)\b/, 'Sticker'], [/\billustration\b/, /\b(illustration\w*|illustrazion\w*|ilustracion\w*)\b/, { it: 'Illustrazione', es: 'Ilustracion', en: 'Illustration' }],
    [/\bfirst partner\b/, /\b(first partner|premiers? partenaires?|erste partner|primi? compagni?o?|primer companero|primeros companeros)\b/, { fr: '(First Partner, Premiers Partenaires)', de: '(First Partner, Erste Partner)', it: '(First Partner, Primo Compagno)', es: '(First Partner, Primer Compañero)', en: 'First Partner' }],
    [/\bv union\b/, /\bv ?union\b/, 'V-Union'], [/\btoolkit\b/, /\b(toolkit|boite outils|outils|werkzeug\w*|trainer kit)\b/, 'Toolkit'], [/\bcalendar\b/, /\b(calendar|calendrier|kalender|calendario|avent|advent\w*|avvento|adviento)\b/, '(Calendar, Calendrier)'],
    [/\bknock out\b/, /\b(knock ?out|k ?o)\b/, 'Knock Out'], [/\bcollector chest\b/, /\b(chest|valisette|mallette|koffer|valigetta|maletin)\b/, { fr: '(Collector Chest, Valisette)', de: '(Collector Chest, Koffer)', it: '(Collector Chest, Valigetta)', es: '(Collector Chest, Maletin)', en: 'Collector Chest' }], [/\bstadium\b/, /\b(stadium|stade|stadion|stadio)\b/, 'Stadium'],
    [/\bepic\b/, /\bepi\w*\b/, 'Epic'], [/\bdeluxe\b/, /\bdeluxe\b/, 'Deluxe'], [/\btournament\b/, /\b(tournament|tournoi|turnier|torneo)\b/, 'Tournament'], [/\bpremium deck\b/, /\bdeck\b/, 'Deck'],
    [/\bspecial collection\b/, /\b(special\w*|spezial\w*|collection|kollektion|collezione|coleccion)\b/, ''], [/\bpremium collection\b/, /\bpremium\b/, 'Premium'],
    [/\bcostco\b/, /\bcostco\b/, 'Costco'], [/\bsam club\b/, /\bsam club\b/, 'Sam\'s Club'], [/\bbundle\b/, /\bbundle\b/, 'Bundle'], [/\benhanced\b/, /\benhanced\b/, 'Enhanced'],
    [/\btheme deck\b/, /\b(theme|thema\w*|tematico|tema|tematica)\b/, '(Theme, Thème)'], [/\bbattle deck\b/, /\b(battle|combat|kampf\w*|lotta|combate)\b/, 'Battle'], [/\bleague\b/, /\b(league|ligue|liga|lega)\b/, 'League'],
  ];
  const nombreDe = (n, mot) => { const m = new RegExp('(\\d+) (?:' + mot + ')').exec(n); return m ? +m[1] : 0; };

  // Extensions qui donnent aussi leur nom à toute la série (« Écarlate et Violet : Flammes Obsidiennes ») : ce nom seul ne dit rien
  const SERIES = new Set(['sv01', 'swsh1', 'sm1', 'xy1', 'bw1', 'me01', 'dp1', 'pl1', 'hgss1', 'ex1']);
  // Tout ce qu'un vendeur écrit d'autre sur ces boîtes-là (mots simplifiés par plat())
  const COURANT = new RegExp('^(?:' + [
    '\\d+(?:er|x|e|eme)?|.{1,2}|(?:sv|me|swsh|sm|xy|bw)0?1(?:de|en|fr|it|es)?|svi|ssh|meg|sum|mega',
    'pokemon|tcg|jcc|gcc|nintendo|company|international|trading|game|jeu|spiel|gioco|juego|coleccionable|card|cart[ae]|karten?|sammelkarten(?:spiel)?|collectionner',
    'booster(?:pack|box)?|pack(?:ung|et)?|paquete?|pacchett[oi]|bustin[ae]|bust[ae]|sobre|pochette|umschlage|display|box|boite|scatola|caja|confezion[ei]|etb|ttb|elite|trainer|top|dresseur|coffret|set|allenatore|fuoriclasse|entrenador|bundle|lot',
    'neu[fv]?e?|new|nuov[oaie]|nuev[oa]|brand|brandneu\\w*|nagelneu\\w*|ovp|original\\w*|scellee?|sealed|sigillat[oaie]|precintad[oa]|sellad[oa]|versiegelt|eingeschweisst|ungeoffnet|unopened|cellophane|shrink|usine|factory|fabbrica|fabrica|fabrik|etat|zustand',
    'officielle?|official|offiziell|ufficiale|oficial|authenti\\w*|francai\\w*|french|fra|version|langue|deutsche?|german|ger|englische?|english|anglai\\w*|eng|inglese|ingle|italian[oa]?|italien\\w*|ita|espanola?|spanish|spanisch|esp|allemande?|sprache|lingua',
    'base|basi|serie|extension|espansione|edition|edizione|rouge|red|rosso|purple|violet|viola|illu|illustration|artwork|art|vintage|rare|selten|noel|ref|singol[oa]|stuck|pezz[oi]|piece|unite|avec|mit|con|with|pour|per|fur|for|sou|jamai',
    'livraison|envoi|envio|rapide|veloce|gratuite?|grati|suivie?|versand|kostenlo\\w*|schnell\\w*|spedizione|shipping|ship|tracked|free|fast|stock|dispo|disponib\\w*|lager|lieferbar|sofort|subito|immediat\\w*',
  ].join('|') + ')$');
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
    for (const m of t.matchAll(CODE)) if (FAMILLE[m[1]] && +m[2] < 14) out.push(FAMILLE[m[1]] + '|' + (+m[2]) + (m[3] ? '.5' : ''));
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
    const parNom = new Map(); for (const v of (pokemon || new Map()).values()) for (const n of v) if (n.trim().length > 2 && !parNom.has(n.trim())) parNom.set(n.trim(), v);
    return { sets: S, parId: new Map(S.map(s => [s.id, s])), pokemon, parNom, series: S.filter(s => SERIES.has(s.id)).flatMap(s => s.noms) };
  }

  // L'extension d'un produit : son nom ouvre le nom Cardmarket (« Delta Reign Booster Box », « 151 Booster »)
  function extensionDe(nomCm, base) {
    const n = ' ' + String(nomCm).toLowerCase().replace(/’/g, "'") + ' ';
    if (/^ 151\b/.test(n)) return 'sv03.5';
    if (/^ team rocket('s| tins)/.test(n)) return null; // « Team Rocket's Mewtwo ex Tin » (2025) n'est pas de l'extension de 2000
    const cherche = nm => base.parLongueur.find(([en]) => nm.startsWith(' ' + en) && !/[a-z0-9]/.test(nm[en.length + 1]));
    base.parLongueur = base.parLongueur || base.sets.map(s => [s.name.en.toLowerCase().replace(/’/g, "'"), s.id]).sort((a, b) => b[0].length - a[0].length);
    const m = cherche(n) || cherche(n.replace(/^ (ex|pokémon tcg|pokémon|pokemon) /, ' '));
    return m ? m[1] : null;
  }

  // Noms de chaque Pokémon dans les 6 langues d'Europe, lus dans la base de cartes : le nom le plus fréquent de ses cartes.
  // En deux temps, pour que l'appli puisse compter par petits paquets sans figer l'écran.
  const L6 = ['en', 'fr', 'de', 'it', 'es', 'pt'];
  function compter(par, cartes) {
    for (const c of cartes) {
      if (!c.dex || !c.n) continue;
      let m = par.get(c.dex); if (!m) par.set(c.dex, m = {});
      for (const l of L6) if (c.n[l]) { const v = c.n[l].replace(/[\s-]+(ex|gx|v|vmax|vstar|v[ -]?astro|v-union|break|lv\.? ?x|legend|star|prime|☆|δ)$/i, ''), t = m[l] || (m[l] = new Map()); t.set(v, (t.get(v) || 0) + 1); }
    }
    return par;
  }
  function especes(par) {
    const M = new Map();
    for (const m of par.values()) {
      const a = {};
      for (const l of L6) { let b = '', n = 0; for (const [v, k] of m[l] || []) if (k > n || k === n && v.length < b.length) { b = v; n = k; } if (b) a[l] = b; }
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
    // « Mega Charizard X » et « Mega Charizard Y » : la lettre dit laquelle
    const lettre = (/\b(?:charizard|mewtwo|raichu) ([xyz])\b/.exec(n) || [])[1] || '';
    // Deck à thème : son nom à lui (« Blackout », « Zap! ») ; les decks d'une même extension n'ont pas le même prix
    const propre = type === 'deck' ? n.replace(/\b(theme|battle|premium|league|deck|ex|mega|pokemon|half)\b/g, ' ').trim().split(/ +/).filter(m => m.length > 2 && !pk.some(v => v.some(k => k.includes(' ' + m + ' ')))) : [];
    const an = +String((st && st.date) || (x.added > '2016' ? x.added : '')).slice(0, 4) || 0, coffre = /\bcollector chest\b/.test(N), classeur = /\bbinder\b/.test(N);
    // « Series 2 », « Fall 2025 » : la même boîte existe avec un autre numéro ou une autre année
    const serieNo = (/\bserie (\d)\b/.exec(n) || [])[1] || '', annee = (/\b(20\d\d)\b/.exec(n) || [])[1] || '';
    // Nombre de boosters écrit dans le nom : « 3-Pack Blister », « Sleeved Booster » (un seul)
    const paquets = type === 'booster' || /\bsleeved\b/.test(N) ? 1 : +(/\b(\d) pack\b/.exec(N) || [])[1] || 0;
    // Les noms des autres extensions : écrits dans le titre, ils disent que la boîte n'est pas celle-ci
    const autres = [], longs = [];
    if (st) for (const s of base.sets) if (s !== st) for (const nm of s.tous) {
      if (nm.length < 6) continue;
      if (st.noms.some(m => nm !== m && nm.includes(m))) longs.push(nm); // un nom plus long qui contient le nôtre (« Prismatic Evolutions » pour « Evolutions »)
      if (!SERIES.has(s.id) && !(st.date > '2011' && s.date < '2011') && !(st.id === '30th' && s.id === 'cel25') && !st.noms.includes(nm)) autres.push(nm);
    }
    const un = l => (l.length ? new RegExp(l.join('|')) : null), siens = st ? [...st.tous].sort((a, b) => b.length - a.length) : [];
    return { autres: un(autres), longs: un(longs), siens, x, st, setId, type, carton, mots, q, pk, mega, ex, lettre, propre, serieNo, annee, an, coffre, classeur, paquets, pc: /\bpokemon center\b/.test(N), nb: nombreDe(n, 'pack|booster|card'), serie: st && SERIES.has(st.id), asie: !!x.asia };
  }

  // Le titre parle-t-il bien de cette boîte ? Renvoie null, ou { langue }
  function lire(titre, E, base, pays) {
    // « 10 cartes », « jeu de cartes à collectionner » : la description du jeu, pas une carte vendue seule
    const net = brut(titre).replace(/\b(?:jeu de )?cartes? a collectionner\b|\b\d+[ -](?:cartes?|cards?|karten|cartas?)\b|\b(?:cartes?|cards?|karten?|cartas?) pokemon\b|\bpokemon (?:cartes?|cards?|karten?|cartas?)\b/g, ' pokemon ');
    const t = plat(titre), t2 = ' ' + net.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    for (const re of REFUS) if (re.test(t2)) return null;
    if (/\b\d{1,3} ?\/ ?\d{2,3}\b/.test(titre || '')) return null; // « 123/200 » : une carte
    // « Lot de 6 boosters » est le nom français du bundle, « blister carton » celui d'un booster sous carton : pas des lots
    if (!E.carton && LOT.test(E.type === 'bundle' ? t2.replace(/ lot (?:de )?6 boosters? /, ' ') : t2.replace(/ blister carton(?:ne)? /, ' blister '))) return null;
    const bonus = E.type === 'blister'; // « 3 boosters + promo Otaria » : c'est bien ce qu'il y a dans le blister
    if (!bonus && PROMO.test(t2)) return null;
    if (/\d\+\d/.test(titre || '') || /(?<!\d)\+/.test(bonus ? String(titre || '').replace(/\+[^+]*(promo|coin|pi[eè]ce|m[uü]nze|moneta|moneda)/i, ' ') : titre || '')) return null; // « ETB + figurine » : plus d'un produit pour ce prix
    const ans = E.an && (String(titre || '').match(/\b(?:199|20[0-3])\d\b/g) || []);
    if (ans && ans.length && !ans.some(a => Math.abs(a - E.an) < 2)) return null; // l'année d'une autre version de la boîte
    const langue = langueTitre(titre, E.st && E.st.name, pays);
    if (!E.asie && ASIE[langue]) return null;
    if (E.pc !== T_PC.test(t2)) return null;
    // Extension : un de ses noms, et aucune autre
    if (E.st) {
      const codes = codesDe(t2), code = E.st.code;
      if (code && codes.some(c => c !== code)) return null; // le code d'une autre extension, ou de deux à la fois
      if (E.longs && E.longs.test(t)) return null;
      let reste = t, vu = false;
      if (E.st.id === 'sv03.5') { vu = / 151 /.test(t); reste = t.replace(/ 151 /g, ' '); }
      else for (const nom of E.siens) if (reste.includes(nom)) { vu = true; reste = reste.split(nom).join(' '); }
      // Le code imprimé suffit, sauf EV10.5, que Foudre Noire et Flamme Blanche partagent ; personne n'écrit « Set de Base » sur un deck
      if (!vu && !(code && codes.includes(code) && !/^sv10\.5/.test(E.st.id)) && !(E.type === 'deck' && E.setId === 'base1')) return null;
      for (const nom of base.series) reste = reste.split(nom).join('  '); // « Mega Evolution » écrit devant le nom de l'extension
      if (E.autres && E.autres.test(reste)) return null;
      // « Méga-Évolution » est le nom de l'extension et de toute la série : sans le code (ME01), un mot inconnu est presque toujours
      // le nom d'une autre extension, mal écrit, mal traduit ou pas encore sortie (« Méga-Évolution Flammes Fantastiques »)
      if (E.serie && !codes.includes(code) && reste.split(' ').some(m => m && (m === '151' || !COURANT.test(m)) && !E.pk.some(noms => noms.some(k => k.includes(' ' + m + ' '))))) return null;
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
    else if (E.type === 'booster') { if (!T_BOOSTER.test(t2) || TROIS.test(brut(titre).replace(/[^a-z0-9]+/g, ' ')) || etb || dis || demi || bun || upc || bli || tin || bb || deck || /\b(box|boite|coffret|collection|kollektion|collezione|coleccion|carte|card|karte|carta|holo|artset|art set|set (?:de |of )?4|por\w*folio|classeur|binder|album|poster|kit|figur\w*|pins?|portachiavi)\b/.test(t2)) return null; }
    else if (E.type === 'blister') { if (!bli || etb || dis || bun || upc || tin || bb) return null; }
    else if (E.type === 'minitin') { if (!/\bmini\b/.test(t2) || !tin || etb || dis && !E.carton || upc || bb) return null; }
    else if (E.type === 'tin') { if (!tin || /\bmini\b/.test(t2) || etb || dis || upc || bb) return null; }
    else if (E.type === 'bb') { if (!bb || etb || upc || tin || dis && !E.carton) return null; }
    else if (E.type === 'deck') { if (!deck || etb || dis || upc || tin) return null; }
    else if (!(T_COFFRET.test(t2) || E.coffre) || etb || dis || upc || bli || tin && !E.coffre || bb) return null;
    // Un classeur vide n'est pas le coffret qui contient un classeur
    if (E.classeur && (!/\b(collection|kollektion|collezione|coleccion|coffret|boosters?|packs?|v ?union)\b/.test(t2) || /\b(ultra pro|vault ?x|pochettes?|poches|pockets?|personnalis\w*|taschen|tasche)\b/.test(t2))) return null;
    // « 3 boosters » n'est pas un booster ; un tripack en a bien trois
    if (E.paquets && [...t2.replace(CODE, ' ').replace(/ 151 /g, ' ').matchAll(PAQUETS)].some(m => +m[1] !== E.paquets)) return null;
    for (const re of E.mots) if (!re.test(t2)) return null;
    if (E.serieNo && !t.includes(' serie ' + E.serieNo + ' ') || E.annee && !t.includes(' ' + E.annee + ' ')) return null;
    for (const m of E.propre) if (!t.includes(' ' + m + ' ') && !t.replace(/ /g, '').includes(m)) return null;
    for (const noms of E.pk) if (!noms.some(n => t.includes(n))) return null;
    if (E.pk.length && E.mega && !/\b(mega|m|me ?0?\d)\b/.test(t2)) return null;
    if (E.lettre) {
      const vues = (t2.match(/ [xyz](?= )/g) || []).map(m => m.trim());
      if (vues.length ? !vues.includes(E.lettre) || vues.length > 1 && new Set(vues).size > 1 : E.type === 'tin' || E.type === 'coffret') return null; // les deux existent dans ce format
    }
    // Deux versions de la même boîte (« Lucario » et « Gardevoir »), ou plusieurs boîtes ensemble : un autre Pokémon dans le titre
    if (E.pk.length && base.parNom) {
      const lus = t.trim().split(' ');
      for (let i = 0; i < lus.length; i++) for (const k of [lus.slice(i, i + 2).join(' '), lus[i]]) {
        const v = base.parNom.get(k); if (!v) continue;
        if (!E.pk.includes(v)) return null;
        if (k.includes(' ')) i++; break;
      }
    }
    return { langue };
  }

  /* Un prix trop bas pour être cette boîte (la cote est celle de Cardmarket, en euros). Une display de 18 boosters coûte la moitié
     d'une display de 36, et le vendeur ne l'écrit pas toujours : sans le nombre dans le titre, on demande un prix plus proche. */
  const plancher = E => (E.an >= 2020 ? .5 : .42); // avant 2020, une boîte française ou italienne vaut parfois moins de la moitié de l'anglaise
  function plausible(E, titre, prix, cote) {
    if (!(cote > 0) || !(prix > 0)) return prix > 0;
    const sur = E.type !== 'display' || /\b(36|216)\b/.test(titre);
    return prix >= cote * (sur ? plancher(E) : .66) && prix <= cote * 3 + 15;
  }
  // Les mêmes limites pour la recherche eBay, dans la monnaie du site (taux : 1 € = …)
  const bornes = (E, cote, taux) => (cote > 0 && taux > 0 ? `${Math.floor(cote * plancher(E) * taux)}-${Math.ceil((cote * 3 + 15) * taux)}` : '');

  /* La recherche à envoyer à eBay (100 caractères au plus) : « (nom anglais, nom local) (type, type) » */
  const SITE_LANGUE = { fr: 'fr', befr: 'fr', be: 'fr', de: 'de', at: 'de', ch: 'de', it: 'it', es: 'es' };
  function requete(E, site) {
    const lg = SITE_LANGUE[site] || 'en', st = E.st;
    const net = s => s.replace(/[:()]/g, ' ').replace(/[ᵉ°º]\.?/g, 'e').replace(/&/g, ' ').replace(/\s+/g, ' ').trim();
    const ou = l => { const u = [...new Set(l.filter(Boolean))]; return u.length > 1 ? `(${u.join(', ')})` : u[0] || ''; };
    let noms = [];
    if (st) noms = st.id === 'sv03.5' ? ['151'] : st.id === '30th' ? ['30th', { fr: '30 ans', de: '30 Jahre', it: '30 anni', es: '30 aniversario' }[lg]] : [net(st.name.en), net(st.name[lg] || '')];
    const base1 = E.type === 'deck' && E.setId === 'base1', extra = E.q.map(c => (typeof c === 'string' ? c : c[lg] || c.en));
    const type = E.pc ? 'Pokemon Center' : LETTRES[E.type === 'demi' ? 'display' : E.type === 'blister' && E.paquets === 1 ? 'pochette' : E.type][lg];
    const pk = E.pk.map(v => ou([v.affiche && v.affiche.en, v.affiche && v.affiche[lg]]));
    // le mot du coffret suffit quand il est précis (« Poster », « Classeur ») ; le nom anglais entier quand il n'y a rien d'autre
    const mots = E.type === 'coffret' ? (extra.length ? extra : [type]) : E.type === 'deck' ? [...E.propre, ...extra, type] : [type];
    const numero = E.serieNo ? `(Series ${E.serieNo}, Serie ${E.serieNo})` : E.annee, seul = !st && !pk.length && !extra.length ? net(E.x.name) : '';
    let q = [!st || st.id === 'sv03.5' || SERIES.has(st.id) || base1 ? 'Pokemon' : '', base1 ? '' : ou(noms), seul, ...pk, ...(seul ? [] : mots), numero].filter(Boolean).join(' ');
    if (q.length > 100) q = [ou([noms[0]]), ...pk, ...mots].filter(Boolean).join(' ');
    return q.slice(0, 100);
  }

  /* Un quart des annonces d'Allemagne et d'Italie ne disent pas leur port vers ici. Pour les comparer aux autres, on compte ce que
     demandent les autres vendeurs (médianes de 2 700 annonces, 23/12/2026 : du même pays, puis d'un autre) pour un booster, une
     petite boîte, une grande. Ce chiffre ne sert qu'à choisir : à l'écran, c'est « + port ». */
  const PORTS = [[3, 11], [4, 15], [5, 17]], TAILLE = { booster: 0, blister: 0, minitin: 0, bundle: 1, tin: 1, bb: 1, deck: 1 };
  const portEstime = (E, pays, moi) => PORTS[TAILLE[E.type] == null ? 2 : TAILLE[E.type]][pays === moi ? 0 : 1];

  /* Les annonces à montrer, de vendeurs différents. D'abord les vendeurs bien notés (98 % d'avis positifs, 50 avis), puis 95 % et
     10 avis, puis les autres ; à confiance égale, la moins chère avec le port (total). Une place est gardée pour la moins chère dans
     ma langue ; deux lignes dans la même langue étrangère n'apprennent rien. Une annonce bien plus chère que la meilleure non plus. */
  const confiance = av => (av && av.n >= 50 && av.pc >= 98 ? 1 : av && av.n >= 10 && av.pc >= 95 ? 2 : 3);
  // Mal noté, ou presque inconnu et trop beau pour être vrai
  const louche = (av, prix, cote) => (av && av.n >= 4 && av.pc < 95) || (!(av && av.n >= 10) && prix < cote * .7);
  function choisir(l, places, langue) {
    const tri = [...l].sort((a, b) => confiance(a.av) - confiance(b.av) || a.total - b.total), pris = [];
    const prendre = (o, max) => { if (o && pris.length < places && (!max || o.total <= pris[0].total * max) && !pris.some(y => y === o || y.v && y.v === o.v)) pris.push(o); };
    prendre(tri[0]); prendre(tri.find(o => o.langue === langue && confiance(o.av) < 3));
    for (const o of tri) if (confiance(o.av) === 1 && (o.langue === langue || !pris.some(y => y.langue === o.langue))) prendre(o, 1.6);
    for (const o of tri) prendre(o, 1.3); return pris;
  }

  G.CallItTitres = { plat, compter, especes, preparer, extensionDe, exigences, lire, plausible, bornes, requete, langueTitre, confiance, louche, choisir, portEstime };
  if (typeof render !== 'function') return;

  /* ---------- 4. Dans l'appli : les prix côte à côte ---------- */
  // Dans l'Union européenne, on regarde les vendeurs des autres pays (ni douane ni taxe en plus) ; ailleurs, ceux du pays
  const UE = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT MC NL PL PT RO SK SI ES SE'.split(' '));
  const marches = () => { const c = S.country, ici = (COUNTRY[c] || COUNTRY.FR).ebay; return [...new Set([ici, ...(UE.has(c) ? ['fr', 'de', 'it', 'es'] : c === 'CA' ? ['com'] : [])])].slice(0, 5); };
  const vendDepuis = pays => !pays || (UE.has(S.country) ? UE.has(pays) : pays === S.country || S.country === 'CA' && pays === 'US');
  // Lire des centaines de titres prend du temps sur un petit téléphone : par morceaux de quelques millisecondes, l'écran reste fluide
  const souffler = () => new Promise(f => setTimeout(f));
  let BASE = null, baseP = null;
  const preparerTout = () => baseP || (baseP = (async () => {
    const par = new Map(), cartes = CARDS; let t0 = performance.now();
    for (let i = 0; i < cartes.length; i += 400) { compter(par, cartes.slice(i, i + 400)); if (performance.now() - t0 > 6) { await souffler(); t0 = performance.now(); } }
    await souffler();
    return (BASE = preparer(DB.sets.filter(s => s.reg === 'en'), especes(par)));
  })());
  const setDe = id => (id && DB.sets.find(s => s.id === id)) || null;
  // « 151 » : nom trop court pour sealSet() (app.js), qui le laisse sans extension
  const range = x => (/^151\b/.test(x.name) ? { ...x, set: setDe('sv03.5') } : x), nom = x => (UI === 'fr' ? sealNom(range(x)).replace(/(\S): /g, '$1\u00a0: ') : sealNom(range(x)));
  const maj = s => s.replace(/^./, c => c.toUpperCase());

  const DEVISE = { 'co.uk': 'GBP', com: 'USD', ca: 'CAD', 'com.au': 'AUD', ch: 'CHF', pl: 'PLN' }; // les autres eBay : l'euro
  const lus = new Map(); // réponses eBay de la visite : { produit et pays → promesse }
  function lireEbay(x, E) {
    const p = new URLSearchParams({ p: S.country }); for (const m of marches()) { p.append('m', m); p.append('q', requete(E, m)); p.append('b', bornes(E, sPrice(x) || 0, DEVISE[m] ? rate(DEVISE[m]) : 1)); }
    const k = String(p); if (lus.has(k)) return lus.get(k);
    const r = Promise.race([fetch(SHARE_API + '/api/ebay/scelle?' + p).then(r => (r.ok ? r.json() : null)).catch(() => null), new Promise(f => setTimeout(f, 9000, null))]).then(d => { if (!d) lus.delete(k); return d; });
    lus.set(k, r); return r;
  }
  // Petit écran : deux annonces, pour garder le produit bien visible au-dessus
  const PLACES = () => (innerHeight < 720 ? 2 : 3);
  async function offres(d, E, cote) {
    const vus = new Set(), l = []; let t0 = performance.now();
    for (const s of (d && d.sites) || []) for (const a of s.annonces) {
      if (performance.now() - t0 > 5) { await souffler(); t0 = performance.now(); }
      if (vus.has(a.id)) continue; vus.add(a.id); if (!vendDepuis(a.pays)) continue;
      const lu = lire(a.t, E, BASE, a.pays), prix = lu && enEur(a.p, a.d); if (!lu || !plausible(E, a.t, prix, cote) || louche(a.av, prix, cote)) continue;
      const port = a.l == null ? null : enEur(a.l, a.d);
      l.push({ site: s.site, langue: lu.langue, prix, port, total: prix + (port == null ? portEstime(E, a.pays, S.country) : port), pro: a.pro, av: a.av, v: a.v, u: a.u });
    }
    return choisir(l, PLACES(), S.nameLang);
  }

  async function lignes(x, d, E) {
    const cote = sPrice(x) || 0, l = (await offres(d, E, cote)).map(o => {
      const lien = ebayLink(o.u), dom = o.site === 'befr' ? 'be' : o.site, foi = confiance(o.av);
      const qui = foi === 3 ? tr('peu d’avis') : o.pro ? tr('vendeur pro') : '★ ' + (Math.round(o.av.pc * 10) / 10).toLocaleString(LOCALE) + ' %';
      return { nom: o.site === marches()[0] ? 'eBay' : 'eBay.' + dom, sous: [o.langue && LANG[o.langue] ? tr(LANG[o.langue].name) : '', qui], prix: o.prix, port: o.port, total: o.total, lien };
    });
    // aucune annonce sûre : la recherche eBay, sans prix
    if (!l.length) { const m = marches()[0]; l.push({ nom: 'eBay', sous: [], voir: tr('Voir les annonces'), lien: ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(requete(E, m))}&LH_BIN=1`) }); }
    // Cardmarket : l'offre la moins chère du guide de prix du jour ; loin sous le prix moyen, c'est rarement la même boîte en bon état
    const t = x.trend > COTE.ARTEFACT ? x.trend : 0, bas = x.low && x.low >= t * .6;
    l.push({ nom: 'Cardmarket', sous: bas ? [x.asia ? '' : tr('toutes langues')] : t ? [tr('prix moyen')] : [], prix: bas ? x.low : t || null, des: bas, voir: tr('Voir les offres'), lien: { url: `https://www.cardmarket.com/${UI}/Pokemon/Products?idProduct=${x.id}`, partner: false } });
    // du moins cher au plus cher ; à prix écrit égal, le moins de port d'abord, et eBay devant Cardmarket
    return l.sort((a, b) => ecrit(a) - ecrit(b) || (a.total || 1e9) - (b.total || 1e9));
  }
  // Les prix s'écrivent sans centimes à partir de 10 (eur, app.js) : le port qui suit aussi
  const user = v => v * (rate(userCur()) || 1), ecrit = o => (!o.prix ? 1e9 : user(o.prix) >= 10 ? Math.ceil(user(o.prix) - 1e-9) : user(o.prix));
  const port = o => (o.port == null ? tr('+ port') : !o.port ? tr('port offert') : F('+ {0} de port', ecrit(o) >= 10 ? money(Math.ceil(user(o.port) - 1e-9), rate(userCur()) ? userCur() : 'EUR', 0) : eur(o.port)));
  const ligne = o => `<a class="oa-l" href="${esc(o.lien.url)}" target="_blank" rel="noopener${o.lien.partner ? ' sponsored' : ''}"><span class="oa-q"><b>${esc(o.nom)}</b><span>${esc(maj(o.sous.filter(Boolean).join(', ')))}</span></span>
    <span class="oa-p"><b class="${o.prix ? 'num' : 'oa-voir'}">${o.prix ? (o.des ? F('dès {0}', eur(o.prix)) : eur(o.prix)) : esc(o.voir)}</b>${o.prix ? ` <small>${esc(port(o))}</small>` : ''}<span>${esc(tr(o.lien.partner ? 'Lien partenaire' : 'Lien sans commission'))}</span></span></a>`;
  const vide = n => Array.from({ length: n }, () => '<div class="oa-l oa-vide" aria-hidden="true"><span class="oa-q"><b></b><span></span></span><span class="oa-p"><b></b><span></span></span></div>').join('');

  // Chercher ailleurs : le nom du produit et le pays sont déjà remplis. De simples liens, rien n'est lu ni recopié chez eux.
  function ailleurs(x) {
    const n = nom(x), q = /^pok[eé]mon\b/i.test(n) ? n : 'Pokémon ' + n, st = sealSet(range(x)), pays = S.country === 'GB' ? 'uk' : S.country.toLowerCase();
    const a = (url, texte, paye) => `<a href="${esc(url)}" target="_blank" rel="noopener${paye ? ' sponsored' : ''}">${texte}</a>`;
    const google = a(`https://www.google.com/search?udm=28&q=${encodeURIComponent(q)}&gl=${pays}&hl=${UI}`, 'Google'); // udm=28 : l'onglet Shopping
    // Amazon : seulement les produits de moins de trois ans, encore vendus neufs partout
    const recent = ((st && st.date) || x.added || '') > new Date(Date.now() - 3 * 31557600000).toISOString().slice(0, 10), am = recent && window.CallItRevenus && CallItRevenus.shopLink('amazon', q);
    const liens = am ? [a(am.url, 'Amazon', am.partner) + (am.partner ? ` (${esc(linkTag(am))})` : ''), google] : [google];
    return `<p class="oa-plus">${esc(am ? F('Chercher aussi sur {0} ou {1}', '{0}', '{1}') : F('Chercher aussi sur {0}', '{0}')).replace(/\{(\d)\}/g, (m, i) => liens[i])}</p>`;
  }

  /* Le bloc : bloc(x) rend tout de suite la place des lignes, remplir(el, x, faire) y met les prix dès qu'eBay a répondu.
     faire(f) : laisse l'écran accompagner le changement de hauteur s'il y en a un. */
  window.CallItOuAcheter = {
    nom,
    preparer: preparerTout, // à appeler à l'ouverture de l'écran, pour que la première fiche ne l'attende pas
    bloc: x => `<section class="oa"><h3>${esc(tr('Où l’acheter'))}</h3><div class="oa-ls" aria-busy="true">${vide(x.added > '2015' ? PLACES() + 1 : 3)}</div>${ailleurs(x)}</section>`,
    async remplir(el, x, faire) {
      await preparerTout(); const z = el.querySelector('.oa-ls'); if (!z || !el.isConnected) return;
      const E = exigences(x, extensionDe(x.name, BASE), BASE), l = await lignes(x, await lireEbay(x, E), E); if (!el.isConnected) return;
      (faire || (f => f()))(() => {
        z.innerHTML = l.map(ligne).join(''); z.removeAttribute('aria-busy');
      });
    },
  };
})(globalThis);
