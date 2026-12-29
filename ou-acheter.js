/* CallIt! · « Où l'acheter » (demandé par Jérémie le 04/12/2026, codé le 23/12/2026) : pour un produit scellé, les prix demandés
   en ce moment par plusieurs vendeurs, côte à côte. Montré sur la fiche produit de la Boutique 3D (boutique-3d.js) et, depuis le
   24/12/2026, sur la fiche d'un produit scellé (app.js), à la place des boutons eBay et Cardmarket, dans la langue choisie.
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
    /\b(codes?|online code|tcg live|ptcgo|digital\w*|email|psa|bgs|cgc|pca|sgc|graad|beckett|graded|gradee?s?|gradat[aeio]|gradierte?[rsn]?|\w*grading|single card|carte seule|mep ?\d+|svp ?\d+|swsh ?\d{3})\b/,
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
  const LOT = /\b(lots?|lote|lotto|konvolut|sammlung|bundle of|set of|paket|case|carton|karton|cartone|caisse|sealed case|master case)\b|\b(x ?(?:[2-9]|[1-9]\d) ?x?|(?:[2-9]|[1-9]\d) ?(?:x|stuck|stk))\b|(?<!\d )\b[2-9] (?:displays?|etbs?|coffrets?|boxe?s?|top trainer|elite trainer|bundles?|upcs?|tins?|pieces|pezzi|piezas|pcs)\b/;
  const LANGUES = [
    ['ja', /\b(japonais\w*|japanese|japanisch\w*|giapponese|japones\w*|jap|jpn|jp|japan|japon)\b/g], ['ko', /\b(coreen\w*|korean\w*|koreanisch\w*|corean\w*|kor|kr|korea)\b/g],
    ['zh', /\b(chinois\w*|chinese\w*|chinesisch\w*|cinese|chino|chn|cn|chs|cht|zh|simplified|traditional|simplifie|taiwan\w*|hong kong)\b/g], ['id', /\b(indonesi\w*|thai\w*|malais\w*|filipin\w*)\b/g],
    ['fr', /\b(francais\w*|french|franzosisch\w*|francese|frances\w*|fr|fra|vf)\b/g], ['de', /\b(allemand\w*|german|deutsch\w*|tedesc\w*|aleman\w*|de|deu|ger)\b/g],
    ['it', /\b(italien\w*|italian\w*|italienisch\w*|it|ita)\b/g], ['es', /\b(espagnol\w*|spanish|spanisch\w*|spagnol\w*|espanol\w*|castellano|es|esp|spa)\b/g],
    ['pt', /\b(portugais\w*|portuguese|portugiesisch\w*|portoghes\w*|portugues\w*|pt|por)\b/g], ['nl', /\b(neerlandais\w*|dutch|niederlandisch\w*|olandes\w*|nederlands\w*|nl)\b/g],
    ['en', /\b(anglais\w*|english|englisch\w*|inglese|ingles\w*|engels\w*|en|eng|uk|us|usa|vo)\b/g],
  ];
  const ASIE = { ja: 1, ko: 1, zh: 1, id: 1 }, ASIATIQUE = /^(?:japanese|korean|chinese|simplified|traditional|indonesian|thai|jp|ch|th|id)$/;
  const EN_MAJ = {}; const enMaj = m => EN_MAJ[m] || (EN_MAJ[m] = new RegExp('\\b' + m.toUpperCase() + '\\b'));
  // La langue écrite par le vendeur, ou son drapeau ; sinon celle des noms officiels (extension, Pokémon, coffret) quand ils n'existent
  // que dans une langue. Les gros vendeurs font traduire leurs titres pour chaque pays : « Règne Delta » vendu depuis la Lituanie est
  // souvent la boîte anglaise. Un nom ne compte donc que chez un vendeur d'un pays où on parle cette langue.
  const PARLE = { fr: 'FR BE LU CH MC', de: 'DE AT CH LU LI', it: 'IT CH SM', es: 'ES MX', pt: 'PT BR' };
  const DRAPEAUX = { FR: 'fr', DE: 'de', AT: 'de', IT: 'it', ES: 'es', PT: 'pt', BR: 'pt', GB: 'en', US: 'en', JP: 'ja', KR: 'ko', CN: 'zh', TW: 'zh', HK: 'zh' };
  const drapeaux = s => [...new Set((String(s || '').match(/[\u{1F1E6}-\u{1F1FF}]{2}/gu) || []).map(d => DRAPEAUX[[...d].map(c => String.fromCharCode(c.codePointAt(0) - 0x1F1E6 + 65)).join('')]).filter(Boolean))];
  const COFFRETS = { fr: /\b(coffret dresseur|dresseur d ?elite)\b/, de: /\btop trainer box\b/, it: /\ballenatore fuoriclasse\b/, es: /\bentrenador (?:de )?elite\b/ };
  function langueTitre(titre, noms, pays, pokemon, europe) {
    const t = ' ' + brut(titre).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    // « DE », « ES », « EN », « IT » sont aussi des mots courants (« coffret de… ») : comptés seulement en majuscules
    const maj = ' ' + String(titre || '').replace(/[^A-Za-z0-9]+/g, ' ').trim() + ' ';
    // et, quand tout le titre est en majuscules (« BUNDLE DE 6 BOOSTERS »), à la fin ou devant « neuf », « scellé »…
    const crie = (maj.match(/[a-z]/g) || []).length < maj.length * .15;
    for (const [l, re] of LANGUES) for (const m of t.matchAll(re)) {
      if (/^(de|es|en|it|us|por|pt|nl|vo|jp|cn|kr)$/.test(m[1]) && !enMaj(m[1]).test(maj)) continue;
      if (crie && /^(de|es|en)$/.test(m[1]) && !/^ (?:$|neu|new|nuov|ovp|seal|scel|sigil|versi|edit|stock|dispo|ship)/.test(t.slice(m.index + m[0].length))) continue;
      return l;
    }
    const dr = drapeaux(titre); if (dr.length === 1) return dr[0];
    const p = plat(titre), vues = new Set(Object.keys(COFFRETS).filter(l => COFFRETS[l].test(t)));
    for (const n of [noms, ...(pokemon || [])]) for (const l in n || {}) if (l !== 'en' && n[l] && plat(n[l]) !== plat(n.en) && p.includes(plat(n[l]))) vues.add(l);
    const [l] = vues; if (vues.size) return vues.size === 1 && (!pays || !PARLE[l] || PARLE[l].includes(pays)) ? l : null;
    /* Rien de tout ça : la boîte d'Europe est l'anglaise chez un vendeur dont le pays n'a pas d'édition à lui (Pays-Bas, Royaume-Uni…), ou
       qui écrit le nom anglais d'une extension qui en a un autre chez lui ; la française chez un vendeur français. En Italie et en
       Espagne, on ne sait pas. (Juste 98 fois sur 100, sur 3 500 titres du 24/12/2026 où le vendeur écrit la langue.) */
    if (!europe || !pays || /^(IT|SM|ES|MX|BR)$/.test(pays)) return null;
    const siennes = Object.keys(PARLE).filter(l => l !== 'pt' && PARLE[l].includes(pays)); if (!siennes.length) return 'en';
    if (noms && noms.en && p.includes(plat(noms.en)) && siennes.every(l => noms[l] && plat(noms[l]) !== plat(noms.en))) return 'en';
    return /^(FR|MC)$/.test(pays) ? 'fr' : null;
  }

  /* ---------- 2. Le type de boîte ---------- */
  // oui : le titre doit le dire ; non : ce qui montre une autre boîte. q : les mots cherchés sur eBay, par langue.
  const T_ETB = /\b(etb|elite trainer|trainer box elite|dresseur (?:d )?elite|dresseur elite|coffret dresseur|coffret elite|top trainer|trainer top|allenatore fuoriclasse|fuoriclasse|set allenatore|entrenador elite|elite entrenador|caja (?:de )?entrenador|treinador (?:de )?elite|elite dresseur)\b/;
  const T_DISPLAY = /\b(displays?|booster box|boosterbox|booster boxen|boite (?:de )?boosters?|boite (?:de )?36|box (?:da |de |di )?36|36 (?:er|boosters?|packs?|buste|bustine|sobres|pacchetti)|box 36|36er|caja (?:de )?(?:36|sobres)|box bustine|tray)\b/, T_BOITE = /\bbox\b|\bbooster boite\b/; // « Booster Boîte scellée » : « Booster Box » traduit par eBay
  // Produits d'Asie : « booster box » et « display » dans les titres qu'eBay traduit lui-même (vendeurs d'Italie et d'Allemagne)
  const TRADUITE = / (?:boites? de rappel|presentoirs?|ecrans?|affichages?)(?= )/g;
  // D'autres boîtes de la même sortie s'appellent aussi « display » ou « box » : à exposer (deux ou trois boosters et une carte), pochettes, pièce…
  const AUTRE_BOITE = /\b(sleeves?|coins?|magnet|gift|luxury|futuristic|blind|(?:first|original) partners?|(?:display|showcase|theme[ds]?) (?:sets?|kits?))\b/;
  const QUELQUES = /\b[1-9] (?:packs?|boosters?|buste|bustine|sobres|enveloppes?)\b(?! (?:box|display))/;
  // Deux éditions chinoises, deux prix : traditionnel (Taïwan, « M6aF ») et simplifié (« CSV8C »)
  const TRADITIONNEL = /\b(tradi[tz]ion\w*|tradicional\w*|t (?:chinese|chinesisch|chinois\w*|cinese|chino|chn|cn|ch)|cht|taiwan\w*|hong kong|(?:sv|sm|s|m)\d\d?[a-z]? ?f)\b/;
  const SIMPLIFIE = /\b(simplifi\w*|vereinfacht\w*|semplificat\w*|simplificad\w*|s (?:chinese|chinesisch|chinois\w*|cinese|chino|chn|cn|ch)|chs)\b/;
  const T_DEMI = /\b(18 (?:boosters?|packs?|buste|bustine|sobres|er)|18er|demie? (?:displays?|boites?)|half (?:booster )?box|halbes display|mini display|small display|(?:display|box|boite) (?:de |da |di )?18|mezzo)\b/;
  const T_BUNDLE = /\b(bundles?|bundel|6 (?:boosters?|er booster|packs?|buste|bustine|sobres)|booster bundle|faisceau)\b/;
  const T_UPC = /\b(ultra premium|upc|super premium|spc)\b/, T_SPC = /\b(super premium|spc)\b/; // deux coffrets différents
  const T_BOOSTER = /\b(boosters?|bustin[ae]|bust[ae]|sobres?|booster ?packs?|pack (?:de )?booster|pacchett[oi])\b/;
  const T_BLISTER = /\b(blisters?|sleeved|sous blister|checklane|manicott[oi]|manica|tripack|3 ?pack|tri pack|duo ?pack|hanger)\b/;
  const T_TIN = /\b(tins?|pokebox\w*|pokeball tin|boite metal\w*|tin box|lata|latas|blechdose|dose|scatola (?:da collezione )?(?:in )?metallo|mini ?tins?|minibox)\b/;
  const T_COFFRET = /\b(coffrets?|boites?|box|collections?|kollektion\w*|collezion\w*|coleccion\w*|caja|set|premium|figurine?s?|figuren?|classeur|binder|poster|raccoglitore|album|sammelalbum|carpeta|pins?|kits?|toolkit|calendar|calendrier|\w*kalender|calendario)\b/;
  const T_BB = /\b(build (?:and )?battle|build|avant premiere|prerelease|pre release|preliminaire|kampf box|kits? (?:d )?(?:avant|ap))\b/;
  const T_DECK = /\b(\w*decks?|mazzo|baraja|starter)\b/;
  const PAQUETS = /\b(\d{1,3}) ?(?:er )?(?:x )?(?:boosters?|boosterpacks?|packs?|buste|bustine|sobres|pacchetti|paquets)\b(?! (?:box|boxen|display|bundle)\b)/g;
  const T_PC = /\b(pokemon center|pokemoncenter|center pokemon|centre pokemon|poke ?center|pc)\b/;
  const LETTRES = {
    etb: { fr: '(ETB, Elite Trainer, Dresseur)', de: '(ETB, Elite Trainer, Top-Trainer)', it: '(ETB, Elite Trainer, Allenatore)', es: '(ETB, Elite Trainer, Entrenador)', en: '(ETB, Elite Trainer)' },
    display: { fr: '(Display, Booster Box)', de: '(Display, Booster Box)', it: '(Display, Booster Box, Box 36)', es: '(Display, Booster Box, Caja)', en: '(Booster Box, Display)' },
    bundle: { fr: 'Bundle', de: 'Bundle', it: 'Bundle', es: 'Bundle', en: 'Bundle' },
    upc: { en: '(Ultra Premium, UPC)' }, spc: { en: '(Super Premium, SPC)' },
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
    [/\bsurprise box\b/, /\b(surprise|sorpresa|uberraschung\w*)\b/, { fr: 'Surprise', de: '(Surprise, Überraschungsbox)', it: '(Surprise, Sorpresa)', es: '(Surprise, Sorpresa)', en: 'Surprise' }], [/\baccessory pouch\b/, /\b(pouch|pochette|trousse|tasche|astuccio|estuche|bolsa|accessor\w*|accessoire\w*|zubehor\w*)\b/, '(Pouch, Pochette)'],
    [/\b(premium )?figure\b/, /\b(figur\w*|statuina|statuetta)\b/, '(Figure, Figurine)'],
    [/\bpin\b/, /\b(pins?|spilla|spille|anstecker|badge)\b/, 'Pin'], [/\btech sticker\b/, /\b(stickers?|autocollants?|adesiv\w*|pegatinas?)\b/, 'Sticker'], [/\billustration\b/, /\b(illustration\w*|illustrazion\w*|ilustracion\w*)\b/, { it: 'Illustrazione', es: 'Ilustracion', en: 'Illustration' }],
    [/\bfirst partner\b/, /\b(first partner|premiers? partenaires?|erste partner|primi? compagni?o?|primer companero|primeros companeros)\b/, { fr: '(First Partner, Premiers Partenaires)', de: '(First Partner, Erste Partner)', it: '(First Partner, Primo Compagno)', es: '(First Partner, Primer Compañero)', en: 'First Partner' }],
    [/\bv union\b/, /\bv ?union\b/, 'V-Union'], [/\btoolkit\b/, /\b(toolkit|boite outils|outils|werkzeug\w*|trainer kit)\b/, 'Toolkit'], [/\bcalendar\b/, /\b(calendar|calendrier|kalender|calendario|avent|advent\w*|avvento|adviento)\b/, '(Calendar, Calendrier)'],
    [/\bknock out\b/, /\b(knock ?out|k ?o)\b/, 'Knock Out'], [/\bcollector chest\b/, /\b(chest|valisette|mallette|koffer|valigetta|maletin)\b/, { fr: '(Collector Chest, Valisette)', de: '(Collector Chest, Koffer)', it: '(Collector Chest, Valigetta)', es: '(Collector Chest, Maletin)', en: 'Collector Chest' }], [/\bstadium\b/, /\b(stadium|stade|stadion|stadio)\b/, 'Stadium'],
    [/\bepic\b/, /\bepi\w*\b/, 'Epic'], [/\bdeluxe\b/, /\bdeluxe\b/, 'Deluxe'], [/\btournament\b/, /\b(tournament|tournoi|turnier\w*|torneo)\b/, { fr: '(Tournament, Tournoi)', de: '(Tournament, Turnier, Turnierkollektion)', it: '(Tournament, Torneo)', es: '(Tournament, Torneo)', en: 'Tournament' }], [/\bpremium deck\b/, /\bdeck\b/, 'Deck'],
    [/\bspecial collection\b/, /\b(special\w*|spezial\w*|collection|kollektion|collezione|coleccion)\b/, ''], [/\bpremium collection\b/, /\bpremium\b/, 'Premium'],
    [/\bcostco\b/, /\bcostco\b/, 'Costco'], [/\bsam club\b/, /\bsam club\b/, 'Sam\'s Club'], [/\bbundle\b/, /\bbundle\b/, 'Bundle'], [/\benhanced\b/, /\benhanced\b/, 'Enhanced'],
    [/\btheme deck\b/, /\b(theme\w*|thema\w*|tematico|tema|tematica)\b/, { fr: '(Theme, Thème)', de: '(Theme, Themendeck)', it: '(Theme, Tematico)', es: '(Theme, Temática)', en: 'Theme' }],
    [/\bbattle deck\b/, /\b(battle|combat|kampf\w*|lotta|combate)\b/, { fr: '(Battle, Combat)', de: '(Battle, Kampf, Kampfdeck)', it: '(Battle, Lotta)', es: '(Battle, Combate)', en: 'Battle' }], [/\bleague\b/, /\b(league|ligue|liga|lega)\b/, { fr: '(League, Ligue)', de: '(League, Liga)', it: '(League, Lega)', es: '(League, Liga)', en: 'League' }],
    [/\bfirst battle\b/, /\b(first battle|premiers? combats?|erste[rs]? kampf|prim[ao] (?:lotta|combattimento|battaglia)|primer combate)\b/, { fr: '(First Battle, Premier Combat)', de: '(First Battle, Erster Kampf)', it: 'First Battle', es: '(First Battle, Primer Combate)', en: 'First Battle' }],
    // Deux boîtes de la même extension, ou deux formes du même Pokémon
    [/\bsingle strike\b/, /\b(single (?:rapid )?strike|poing final|fokussiert\w*|singolcolpo|brusco|rouge|rote?|red|ross[oa]|rojo)\b/, { fr: '(Single Strike, Poing Final)', de: '(Single Strike, Fokussierter)', it: '(Single Strike, Singolcolpo)', es: '(Single Strike, Brusco)', en: 'Single Strike' }],
    [/\brapid strike\b/, /\b(rapid (?:single )?strike|mille poings|fliessend\w*|pluricolpo|fluido|bleue?|blaue?|blue?|azul)\b/, { fr: '(Rapid Strike, Mille Poings)', de: '(Rapid Strike, Fließender)', it: '(Rapid Strike, Pluricolpo)', es: '(Rapid Strike, Fluido)', en: 'Rapid Strike' }],
    [/\bice rider\b/, /\b(ice rider|cavalier (?:du )?froid|schimmelreiter|cavaliere glaciale|jinete glacial)\b/, { fr: '(Ice Rider, Froid)', de: '(Ice Rider, Schimmelreiter)', it: '(Ice Rider, Glaciale)', es: '(Ice Rider, Glacial)', en: 'Ice Rider' }],
    [/\bshadow rider\b/, /\b(shadow rider|cavalier (?:d )?effroi|rappenreiter|cavaliere spettrale|jinete espectral)\b/, { fr: '(Shadow Rider, Effroi)', de: '(Shadow Rider, Rappenreiter)', it: '(Shadow Rider, Spettrale)', es: '(Shadow Rider, Espectral)', en: 'Shadow Rider' }],
    [/\bdusk mane\b/, /\b(dusk mane|criniere (?:du )?couchant|abendmahne|criniera (?:del )?vespro|melena crepuscular)\b/, ''], [/\bdawn wing\b/, /\b(dawn wings?|ailes (?:de )?(?:l )?aurore|morgenschwingen|ali (?:dell )?aurora|alas (?:del )?alba)\b/, ''],
    [/\bwhite kyurem\b/, /\b(white|blanc|weisse?s?|bianco|blanco)\b/, ''], [/\bblack kyurem\b/, /\b(black|noir|schwarze?s?|nero|negro)\b/, ''], [/\bprimal\b/, /\b(primal|primo|proto\w*|archeo\w*|primigenio)\b/, ''],
    [/\borigin forme\b/, /\b(origin\w*|ursprung\w*|origen)\b/, ''], [/\bgalarian\b/, /\bgalar\w*\b/, ''], [/\balolan\b/, /\balola\w*\b/, ''], [/\bhisuian\b/, /\bhisui\w*\b/, ''], [/\bpaldean (?!fate)/, /\bpaldea\w*\b/, ''],
    [/\bshiny\b(?! treasure| star)/, /\b(shiny|chromatique|schillernd\w*|cromatic[oa]|variocolor)\b/, ''], [/\bbattle academy\b/, /\b(battle academy|academie (?:de )?combats?|kampfakademie|kampf akademie|accademia (?:di |delle )?(?:lott[ae]|battaglia)|academia (?:de )?combates?)\b/, { fr: '(Battle Academy, Académie de Combat)', de: '(Battle Academy, Kampfakademie)', it: '(Battle Academy, Accademia Lotta)', es: '(Battle Academy, Academia de Combate)', en: 'Battle Academy' }],
    [/\bgift\b/, /\b(gift|cadeau|geschenk\w*|regalo)\b/, { fr: '(Gift, Cadeau)', de: '(Gift, Geschenk)', it: '(Gift, Regalo)', es: '(Gift, Regalo)', en: 'Gift' }], [/\bchallenge\b/, /\b(challenge|defi|herausforderung\w*|sfida|desafio)\b/, ''],
    [/\b(?:starter|start) (?:set|deck|kit)\b/, /\b(starter\w*|start|demarrage|einsteiger\w*|iniziale|inicial|coffret|box|set)\b/, ''],
    [/\bmarnie\b/, /\b(marnie|rosemary|mary|roxy)\b/, '(Marnie, Rosemary, Mary, Roxy)'], [/\biono\b/, /\b(iono|mashynn|enigmara|kissera|e nigma)\b/, '(Iono, Mashynn, Enigmara, Kissera)'],
  ];
  // Le mot qui distingue vraiment, quand celui d'au-dessus est large (« Special Collection » accepte « collection » tout court)
  const PRECIS = new Map([['\\bspecial collection\\b', /\b(special\w*|spezial\w*|especial\w*)\b/]]);
  // Mots du nom Cardmarket qui ne distinguent rien : le type de boîte (lu à part) et le vocabulaire du catalogue
  const TYPES = /\b(?:elite trainer box|booster box|booster bundle|sleeved booster|build battle|(?:ultra|super) premium|theme deck|premium (?:collection|checklane|figure|poster)|special (?:illustration )?collection|mini tin|pokemon center|trading card game|card game|\d+ pack)\b/g;
  const VIDES = /^(?:box|booster|display|tin|blister|pack|bundle|case|collection|collect|set|vol|volume|part|deck|pokemon|card|checklane|version|eu|international|ex|v|vmax|vstar|gx|\d\d?|.|(?:cs|cbb|csv)\w*c)$/;
  // « Mewtwo V », « Mewtwo GX » et « Mewtwo ex » : trois coffrets différents
  const SUFFIXES = [['vmax', /\bv ?max\b/], ['vstar', /\bv ?(?:star|astro)\b/], ['vunion', /\bv ?union\b/], ['gx', /\bgx\b/], ['break', /\bbreak\b/], ['lvx', /\b(?:lv|niv|liv|nv) ?x\b/], ['ex', /\bex\b/], ['v', /\bv\b(?! ?(?:max|star|astro|union)\b)/]];
  const nombreDe = (n, mot) => { const m = new RegExp('(\\d+) (?:' + mot + ')').exec(n); return m ? +m[1] : 0; };

  // Extensions qui donnent aussi leur nom à toute la série (« Écarlate et Violet : Flammes Obsidiennes ») : ce nom seul ne dit rien
  const SERIES = new Set(['sv01', 'swsh1', 'sm1', 'xy1', 'bw1', 'me01', 'dp1', 'pl1', 'hgss1', 'ex1']);
  // Tout ce qu'un vendeur écrit d'autre sur ces boîtes-là (mots simplifiés par plat())
  const COURANT = new RegExp('^(?:' + [
    '\\d+(?:er|x|e|eme)?|.{1,2}|(?:sv|me|swsh|sm|xy|bw)0?1(?:de|en|fr|it|es)?|svi|ssh|meg|sum|mega|hgss',
    'pokemon|tcg|jcc|gcc|nintendo|company|international|trading|game|jeu|spiel|gioco|juego|coleccionable|card|cart[ae]|karten?|sammelkarten(?:spiel)?|collectionner',
    'booster(?:pack|box)?|pack(?:ung|et)?|paquete?|pacchett[oi]|bustin[ae]|bust[ae]|sobre|pochette|umschlage|display|box|boite|scatola|caja|confezion[ei]|etb|ttb|elite|trainer|top|dresseur|coffret|set|allenatore|fuoriclasse|entrenador|bundle|lot',
    'neu[fv]?e?|new|nuov[oaie]|nuev[oa]|brand|brandneu\\w*|nagelneu\\w*|ovp|original\\w*|scellee?|sealed|sigillat[oaie]|precintad[oa]|sellad[oa]|versiegelt|eingeschweisst|ungeoffnet|unopened|cellophane|shrink|usine|factory|fabbrica|fabrica|fabrik|etat|zustand',
    'officielle?|official|offiziell|ufficiale|oficial|authenti\\w*|francai\\w*|french|fra|version|langue|deutsche?|german|ger|englische?|english|anglai\\w*|eng|inglese|ingle|italian[oa]?|italien\\w*|ita|espanola?|spanish|spanisch|esp|allemande?|sprache|lingua',
    'base|basi|serie|extension|espansione|edition|edizione|rouge|red|rosso|purple|violet|viola|illu|illustration|artwork|art|vintage|rare|selten|noel|ref|singol[oa]|stuck|pezz[oi]|piece|unite|avec|mit|con|with|pour|per|fur|for|sou|jamai',
    'demie?|half|halbe\\w*|mezz[oa]|medi[oa]|japon\\w*|japan\\w*|giappon\\w*|jap|jpn|corean\\w*|coreen\\w*|korean\\w*|chino\\w*|chines\\w*|cinese|indonesi\\w*|thai\\w*',
    'livraison|envoi|envio|rapide|veloce|gratuite?|grati|suivie?|versand|kostenlo\\w*|schnell\\w*|spedizione|shipping|ship|tracked|free|fast|stock|dispo|disponib\\w*|lager|lieferbar|sofort|subito|immediat\\w*',
  ].join('|') + ')$');
  // Noms que les vendeurs emploient en plus des noms officiels
  const SURNOMS = {
    '30th': ['30th anniversary', '30th', '30 ans', '30e anniversaire', '30eme anniversaire', '30 eme', '30eme', '30e celebration', '30ans', '30 anniversaire', '30 jahre', '30 anni', '30 anniversario', '30th anniversario', '30 anos', '30 aniversario', '30 celebration', '30c'],
    cel25: ['25th anniversary', '25 ans', '25e anniversaire', '25 anniversaire', '25 jahre', '25 anni', '25 anniversario', '25 aniversario', 'celebration'],
    'sv08.5': ['prismatic', 'prismatique', 'prismatische', 'prismatica', 'prismatiche'], 'swsh10.5': ['pokemon go'], 'sv03.5': ['mew 151'],
    hgss1: ['heart gold soul silver'], 'swsh3.5': ['champion path', 'champions path', 'voie du maitre'], 'sm115': ['hidden fates'], 'sv04.5': ['paldean fate', 'destinee paldea'],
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
    const net = s => String(s).toLowerCase().replace(/’/g, "'").replace(/ ?& ?/g, ' '), n = ' ' + net(nomCm) + ' ';
    if (/^ 151\b/.test(n)) return 'sv03.5';
    if (/^ team rocket('s| tins)/.test(n)) return null; // « Team Rocket's Mewtwo ex Tin » (2025) n'est pas de l'extension de 2000
    const cherche = nm => base.parLongueur.find(([en]) => nm.startsWith(' ' + en) && !/[a-z0-9]/.test(nm[en.length + 1]));
    base.parLongueur = base.parLongueur || base.sets.map(s => [net(s.name.en), s.id]).sort((a, b) => b[0].length - a[0].length);
    const m = cherche(n) || cherche(n.replace(/^ (ex|pokémon tcg|pokémon|pokemon) /, ' '));
    return m ? m[1] : null;
  }

  // Noms de chaque Pokémon dans les 6 langues d'Europe, lus dans la base de cartes : le nom le plus fréquent de ses cartes.
  // En deux temps, chacun par petits paquets, pour que l'appli ne fige pas l'écran.
  const L6 = ['en', 'fr', 'de', 'it', 'es', 'pt'];
  // « Galarian Perrserker », « Shifours Mille Poings », « Schimmelreiter-Coronospa » : le nom seul ; la forme est lue à part (MOTS)
  const FORME = /^(?:(?:Galarian|Alolan|Hisuian|Paldean|(?:Single|Rapid) Strike|(?:Ice|Shadow) Rider|\w+ Mask|Bloodmoon) |(?:Galar|Alola|Hisui|Paldea|[^ ]*(?:Angriff|[Mm]aske|reiter)|Blutmond)-)| (?:(?:de |di |d['’])(?:Galar|Alola|Hisui|Paldea)|Mille Poings|Poing Final|Golpe (?:Fluido|Brusco|Decisivo)|Pluricolpo|Singolcolpo|(?:Cavaliere?|Cavaleiro|Jinete|Masque|M[áa]scara|Maschera) .+|Lune Vermeille|Luna (?:Carmes[íi]|Cremisi)|Lua Sangrenta)$/g;
  function compter(par, cartes) {
    for (const c of cartes) {
      if (!c.dex || !c.n) continue;
      let m = par.get(c.dex); if (!m) par.set(c.dex, m = {});
      for (const l of L6) if (c.n[l]) { const v = c.n[l].replace(/[\s-]+(ex|gx|v|vmax|vstar|v[ -]?astro|v-union|break|lv\.? ?x|legend|star|prime|☆|δ)$/i, '').replace(FORME, ''), t = m[l] || (m[l] = new Map()); t.set(v, (t.get(v) || 0) + 1); }
    }
    return par;
  }
  function especes(par, M = new Map()) {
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
  const PARTOUT = new Map(MOTS.map(m => [m, new RegExp(m[0].source, 'g')]));
  function exigences(x, setId, base) {
    const st = base.parId.get(setId) || null, N = plat(x.name.replace(/\bM(?=[A-Z][a-z]{3,}(?: [XY])? EX\b)/g, 'Mega ')); // « MCharizard X EX »
    let n = N;
    if (st) { const en = plat(st.name.en); const i = n.indexOf(en); if (i >= 0) n = n.slice(0, i) + ' ' + n.slice(i + en.length); }
    n = n.replace(/ +/g, ' ');
    // « Booster (6 Cards) », « Sampling Pack (3 Cards) » : ce n'est pas le booster de 10
    const cartes = +(/\b(\d\d?) card $/.exec(N) || [])[1] || 0;
    let type = 'coffret';
    if (/\belite trainer box\b/.test(N)) type = 'etb';
    else if (/\bsuper premium\b/.test(N)) type = 'spc';
    else if (/\bultra premium\b/.test(N)) type = 'upc';
    else if (/\bbuild battle\b/.test(N)) type = 'bb';
    else if (/\bmini tin\b/.test(N)) type = 'minitin';
    else if (/\btin\b/.test(N)) type = 'tin';
    else if (/\bblister\b/.test(N)) type = 'blister';
    else if (/\bsleeved booster\b/.test(N)) type = 'blister';
    else if (/\bbooster bundle\b/.test(N)) type = 'bundle';
    else if (/\bbooster box\b/.test(N)) type = /\b18 booster/.test(N) ? 'demi' : 'display';
    else if (/\bbooster\b/.test(N) || cartes && /\bpack\b/.test(N)) type = 'booster';
    else if (/\bdeck\b/.test(N) && !/\bcollection\b/.test(N)) type = 'deck';
    const carton = /\b(case|display)\b/.test(n) && type !== 'display' && type !== 'demi' || /\bcase\b/.test(n);
    const mots = MOTS.filter(m => m[0].test(n) && !(/^(?:upc|spc)$/.test(type) && /premium/.test(m[0].source)) && !(type === 'bundle' && /bundle/.test(m[0].source)) && !(type === 'bb' && !/stadium/.test(m[0].source))
      && !(/^\\bpremium collection/.test(m[0].source) && /\b(poster|figure|super premium|ultra premium)\b/.test(n)));
    // Pokémon du nom : dans n'importe quelle langue
    const pk = [], cles = [];
    if (base.pokemon) {
      const lus = n.trim().split(' ');
      for (let i = 0; i < lus.length; i++) for (const k of [lus.slice(i, i + 2).join(' '), lus[i]]) {
        const v = base.pokemon.get(k);
        if (v) { if (!pk.includes(v)) pk.push(v); cles.push(k); if (k.includes(' ')) i++; break; }
      }
    }
    const mega = /\bmega\b/.test(n) && pk.length > 0;
    // « Mega Charizard X » et « Mega Charizard Y » : la lettre dit laquelle
    const lettre = (/\b(?:charizard|mewtwo|raichu) ([xyz])\b/.exec(n) || [])[1] || '';
    const an = +String((st && st.date) || (!x.asia && x.added > '2016' ? x.added : '')).slice(0, 4) || 0, coffre = /\bcollector chest\b/.test(N), classeur = /\bbinder\b/.test(N);
    // « Series 2 », « Fall 2025 » : la même boîte existe avec un autre numéro ou une autre année
    const serieNo = (/\bserie (\d)\b/.exec(n) || [])[1] || '', annee = (/\b(20\d\d)\b/.exec(n) || [])[1] || '';
    // « Gem Pack Vol. 4 » : sept boîtes portent ce nom, à un chiffre près. code : celui du set chinois, écrit devant (« CBB4C »)
    const volume = +(/\b(?:vol|volume|part) (\d\d?)\b|\bset (\d\d?) $/.exec(n) || []).slice(1).find(Boolean) || 0, sigle = (/^((?:cs|cbb|cm|151)[a-z\d.]*c):/i.exec(x.name) || [])[1] || '', code = sigle.toLowerCase().replace('.', ' ');
    // Nombre de boosters écrit dans le nom : « 3-Pack Blister », « Sleeved Booster » (un seul)
    const paquets = type === 'booster' || /\b(sleeved|checklane)\b/.test(N) ? 1 : +(/\b(\d) pack\b/.exec(N) || [])[1] || 0;
    /* Ce que le nom dit encore et que rien d'autre n'explique : « Blackout » (decks à thème, qui n'ont pas le même prix), « VSTAR Universe »
       (extension japonaise), « Azure Legends ». Sans extension ni Pokémon reconnus, c'est la seule chose qui désigne ce produit. */
    let r = n.replace(TYPES, ' '); for (const m of mots) r = r.replace(PARTOUT.get(m), ' '); for (const k of cles) r = r.split(' ' + k + ' ').join(' ');
    const restes = [...new Set(r.trim().split(/ +/))].filter(m => m && !VIDES.test(m) && m !== annee && !(mega && m === 'mega') && !(serieNo && m === 'serie') && !(x.asia && ASIATIQUE.test(m)));
    if (/\bus version\b/.test(n)) restes.push('us');
    // Langue dite par le nom d'un produit asiatique ; les autres existent en japonais, en coréen et en chinois sous le même nom
    const langue = !x.asia ? '' : /\bkorean\b/.test(N) ? 'ko' : code || boiteFig(x.name) || /\b(chinese|simplified|traditional|ch)\b/.test(N) ? 'zh' : /\b(thai|indonesian|id th)\b/.test(N) ? 'id' : /\b(japanese|jp)\b/.test(N) ? 'ja' : '';
    const ecriture = langue !== 'zh' ? '' : /\btraditional\b/.test(N) ? 't' : code || /\b(simplified|s ch)\b/.test(N) ? 's' : '';
    // Rien ne le désigne, ou ce n'est pas un produit neuf : boîte vide, cartes au hasard, sets de cartes à l'unité
    const flou = /^(PCG Set|(Pokémon )?Lot)$/.test(x.cat || '') || /\b(empty|random|code)\b/.test(N) || !st && !pk.length && !restes.length && !mots.some(m => m[2]);
    const seul = type === 'deck' || x.asia || !st && !pk.length; // tous ses mots sont nécessaires
    const sansCode = x.asia ? restes.filter(m => !/^(?:c?(?:sv|bb|sm|s|m)\d+\w*|\d+[a-z]{1,2})$/.test(m)) : restes, nommes = sansCode.length ? sansCode : restes;
    // Le code dit tout le nom d'un set chinois, que chacun traduit à sa façon (« Brilliant Illusions CSV8C ») ; pas « 151C », que quatre sets partagent
    const parCode = !!code && code !== '151c' && (type === 'display' || type === 'booster');
    const clefs = n.replace(TYPES, ' ').trim().split(/ +/).filter(m => m && !VIDES.test(m));
    return { siens: st ? [...st.tous].sort((a, b) => b.length - a.length) : [], x, st, setId, type, carton, mots, q: mots.map(m => m[2]).filter(Boolean), pk, mega, lettre, restes, seul, clefs: [...cles, ...clefs], exige: seul ? nommes.map(m => [t => dit(m, t) || parCode && m !== 'jumbo' && t.includes(' ' + code + ' ')]) : [], refuse: [], nommes,
      suffixe: pk.length ? (SUFFIXES.find(([, re]) => re.test(N)) || [''])[0] : '', serieNo, annee, volume, code, sigle, an, coffre, classeur, paquets, cartes, pc: /\bpokemon center\b/.test(N), serie: st && SERIES.has(st.id), asie: !!x.asia, langue, ecriture, parCode, flou };
  }
  // Les numéros de volume d'un titre : « Vol. 4 », « V4 », « Gem Pack 4 » (mais pas « Pack 18 boosters »), ou dans le code du set (« CBB4 »)
  const NUMEROS = /\b(?:vol(?:umen?)? ?|v)(\d\d?)\b|\b(?:pack|part|set) (\d\d?)\b(?! ?(?:er |x )?(?:boosters|packs|buste|bustine|sobres|car[dt]|kart|booster(?! (?:box|display))))/g;
  function volumes(E, t) {
    const l = [...t.matchAll(NUMEROS)].map(m => +(m[1] || m[2])), c = /^([a-z]+)(\d\d?)[a-z]?c$/.exec(E.code);
    return c && +c[2] === E.volume ? [...l, ...[...t.matchAll(new RegExp(`\\b${c[1]} ?(\\d\\d?)[a-z]{0,2}\\b`, 'g'))].map(m => +m[1])] : l;
  }
  // Un mot du nom dans un titre : au pluriel, collé (« Body Guard »), traduit par eBay (« Pack Gemmes »), ou 151 dans le code « 151C »
  const dit = (m, t) => new RegExp('\\b' + m + (m === '151' ? 'c?' : m === 'gem' ? '(?:me)?s?' : '(?:s|es)?') + '\\b').test(t) || m.length > 6 && t.replace(/ /g, '').includes(m);
  // Les noms des autres extensions : écrits dans le titre, ils disent que la boîte n'est pas celle-ci
  function autresNoms(E, base) {
    const autres = [], longs = [], st = E.st, un = l => (l.length ? new RegExp(l.join('|')) : null);
    if (st) for (const s of base.sets) if (s !== st) for (const nm of s.tous) {
      if (nm.length < 6) continue;
      if (st.noms.some(m => nm !== m && nm.includes(m))) longs.push(nm); // un nom plus long qui contient le nôtre (« Prismatic Evolutions » pour « Evolutions »)
      if (!SERIES.has(s.id) && !(st.date > '2011' && s.date < '2011') && !(st.id === '30th' && s.id === 'cel25') && !st.noms.includes(nm)) autres.push(nm);
    }
    E.autres = un(autres); E.longs = un(longs);
  }

  /* Les voisins du catalogue : même type de boîte, même Pokémon (sinon même extension) et un prix du même ordre. Le titre doit montrer
     ce qui distingue le produit de chacun d'eux, et ne rien dire qui désigne l'un d'eux (« Mewtwo V Box » et « Mewtwo GX Box »). */
  const PAQUET = n => new RegExp(n === 1 ? '\\b(1 ?(?:er )?(?:x )?(?:packs?|boosters?|busta|bustina|sobre)|checklane)\\b' : `\\b(${n} ?(?:er )?(?:x )?(?:packs?|boosters?|buste|bustine|sobres|pacchetti|paquets)${n === 3 ? '|tri ?packs?' : n === 2 ? '|duo ?packs?' : ''})\\b`);
  // Chaque trait du produit : de quoi le reconnaître dans un titre, et s'il y est toujours exigé (lire)
  function traits(E) {
    const t = new Map(), poser = (k, sur, fixe) => t.set(k, { fixe, vu: typeof sur === 'function' ? sur : titre => sur.test(titre) });
    for (const m of E.mots) { const precis = PRECIS.get(m[0].source); poser('m' + m[0].source, precis || m[1], !precis); }
    for (const m of E.restes) poser('r' + m, titre => dit(m, titre), E.seul && E.nommes.includes(m));
    for (const v of E.pk) poser('k' + v.affiche.en, (titre, net) => v.some(k => net.includes(k)), true);
    if (E.st) poser('e' + E.st.id, (titre, net) => E.siens.some(nm => net.includes(nm)), true);
    if (E.mega) poser('mega', /\bmega(?! ?(?:evolution|entwicklung|evolucion))/, true);
    if (E.lettre) poser('lettre' + E.lettre, () => false, true); // lire() la vérifie des deux côtés
    if (E.serieNo) poser('serie' + E.serieNo, new RegExp(`\\bserie?s? ${E.serieNo}\\b`), true);
    if (E.annee) poser('an' + E.annee, new RegExp('\\b' + E.annee + '\\b'), true);
    if (E.volume) poser('vol' + E.volume, titre => volumes(E, titre).includes(E.volume), true);
    if (E.cartes) { const re = new RegExp(`\\b${E.cartes} (?:cartes?|cards?|karten?|cartas?)\\b`); poser('cartes' + E.cartes, (titre, net) => re.test(net), true); } // lire() retire « 5 cartes » du titre : relu dans l'autre
    if (E.suffixe) poser('s' + E.suffixe, SUFFIXES.find(([s]) => s === E.suffixe)[1]);
    if (E.type === 'blister' && E.paquets) poser('p' + E.paquets, /\bsleeved\b/i.test(E.x.name) ? T_BOOSTER : PAQUET(E.paquets));
    return t;
  }
  // Les produits à comparer, par leur nom : ceux du même Pokémon, sinon de la même extension, sinon qui ont les mêmes mots
  function voisins(x, E, produits) {
    const net = s => brut(s).replace(/[’`]/g, "'"), mots = (E.pk.length ? E.pk.map(v => v.affiche.en) : E.st ? [E.st.name.en] : E.restes.length ? E.restes : E.clefs).flatMap(m => net(m).split(/[^a-z0-9.']+/)).filter(m => m.length > 1);
    return mots.length ? produits.filter(y => { if (y.id === x.id) return false; const h = y.hay || net(y.name); return mots.every(m => h.includes(m)); }) : [];
  }
  // l : ces voisins, en [exigences, cote] ; cote : celle du produit
  function distinguer(E, l, cote) {
    const miens = traits(E), refuse = new Map(), bas = cote * plancher(E), haut = cote * 3 + 15, nom = plat(E.x.name), nom2 = ' ' + brut(E.x.name).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    for (const [V, c] of l) {
      if (V.flou || V.type !== E.type || V.carton !== E.carton || V.pc !== E.pc || V.asie !== E.asie) continue;
      const siens = traits(V), plus = [...miens].filter(([k]) => !siens.has(k)).map(([, f]) => f), loin = cote > 0 && c > 0 && (c * .7 > haut || c * 2 < bas);
      if (!loin && plus.length && !plus.some(f => f.fixe)) E.exige.push(plus.map(f => f.vu)); // l'un de ces traits, sauf si le prix suffit à les séparer
      for (const [k, f] of siens) if (!miens.has(k) && !f.vu(nom2, nom)) refuse.set(k, f.vu); // ce que mon propre nom dit aussi ne prouve rien
    }
    E.refuse = [...refuse.values()];
    return E;
  }

  /* Les cinq boîtes chinoises à figurine (26/12/2026). Les quatre « Dream Painting » sont des boîtes surprises vendues à l'unité : les mots
     qui écartent une annonce ailleurs (« blind box », « random », « Vol. 4 ») sont ici ceux du bon produit, d'où une lecture à part. */
  const BOITES_FIG = [
    [/^dream painting collection 151\b/, /\b(151c?|vol(?:ume)? ?1|v1)\b/, '(151, Vol.1)'],
    [/^dream painting collection water\b/, /\b(water|aqua|eau|wasser\w*|acqua|agua|vol(?:ume)? ?2|v2)\b/, '(Water, Vol.2)'],
    [/^dream painting collection eevee\b/, /\b(eevee\w*|eeveelution\w*|evoli\w*|vol(?:ume)? ?3|v3)\b/, '(Eevee, Eeveelutions, Evoli, Vol.3)'],
    [/^dream painting collection pikachu\b/, /\b(pikachu|30(?:th|e|eme)?|vol(?:ume)? ?4|v4)\b/, '(Pikachu, Vol.4)'],
    [/^30th celebration charizard collector ?s figure box\b/, /\b(charizard|dracaufeu|glurak)\b/, ''],
  ];
  const boiteFig = nom => { const n = brut(nom).replace(/[^a-z0-9]+/g, ' ').trim(); return BOITES_FIG.find(([re]) => re.test(n)) || null; };
  // Plusieurs boîtes, boîte ouverte, figurine seule ou rare annoncée, protection
  const PAS_BOITE_FIG = /\b(case|carton|karton|cartone|lots?|full set|set complet|complete set|komplett\w*|completo|(?:x ?)?(?:[2-9]|1\d) ?x|x ?(?:[2-9]|1\d)|(?:[2-9]|1\d) (?:sealed |blind |random )*(?:box|boxe|boxes|boites?|boxen|pieces|pcs|stuck|pezzi)|no shrink|confirmed|secrete?|hidden|chase|loose|sans boite|no box|ohne (?:box|ovp)|figure only|figurine seule|nur figur|solo figura|opened|ouverte?|geoffnet|apert[oa]|abiert[oa]|unsealed|vides?|empty|leer\w*|vuot[ao]|acryl\w*|plexi\w*|protect\w*|protege\w*|protezion\w*|schutz\w*|vitrine|display case|sleeves?|playmat|tapis|sticker|custom|proxy|replica|fake|handmade|3d|pvc|statue|damaged|abime\w*|beschadigt|danneggiat\w*)\b/;
  function lireBoiteFig(titre, f) {
    const t = ' ' + brut(titre).replace(/[^a-z0-9]+/g, ' ').trim() + ' ', reste = t.replace(/\bvol(?:ume)? ?\d\b/g, ' ');
    if (PAS_BOITE_FIG.test(reste) || /\b(japan\w*|japon\w*|giappon\w*|korean\w*|coreen\w*)\b/.test(t) || !f[1].test(t)) return null;
    if (f[2]) { if (!/\bdream painting\b/.test(t) || BOITES_FIG.some(g => g !== f && g[2] && g[1].test(t))) return null; }
    else if (!/\b30(?:th|e|eme)?\b/.test(t) || !/\bfigur\w*/.test(t) || !/\b(box|boite|coffret|scatola|caja|set)\b/.test(t)) return null;
    return { langue: 'zh' }; // ces boîtes n'existent qu'en chinois
  }

  // Le titre parle-t-il bien de cette boîte ? Renvoie null, ou { langue }
  function lire(titre, E, base, pays) {
    if (E.flou) return null;
    const fig = E.asie && boiteFig(E.x.name); if (fig) return lireBoiteFig(titre, fig);
    // « 10 cartes », « jeu de cartes à collectionner » : la description du jeu, pas une carte vendue seule
    const net = brut(titre).replace(/\b(?:jeu de )?cartes? a collectionner\b|\b\d+[ -](?:cartes?|cards?|karten|cartas?)\b|\b(?:cartes?|cards?|karten?|cartas?) pokemon\b|\bpokemon (?:cartes?|cards?|karten?|cartas?)\b/g, ' pokemon ');
    const t = plat(titre), t1 = ' ' + net.replace(/[^a-z0-9]+/g, ' ').trim() + ' ', t2 = E.asie ? t1.replace(TRADUITE, ' display').replace(/ sous blister(?= )/g, ' scelle') : t1; // « neuf sous blister »
    for (const re of REFUS) if (re.test(t2)) return null;
    if (/\b\d{1,3} ?\/ ?\d{2,3}\b/.test(titre || '')) return null; // « 123/200 » : une carte
    // « Lot de 6 boosters » est le nom français du bundle, « blister carton » celui d'un booster sous carton : pas des lots
    const nb = E.volume ? t2.replace(NUMEROS, ' ') : t2; // « Gem Pack Vol. 4 Display » : le volume 4, pas quatre displays
    if (!E.carton && LOT.test(E.type === 'bundle' ? nb.replace(/ lot (?:de )?6 boosters? /, ' ') : E.type === 'display' ? nb.replace(/ [1-3]\d ?x (?=(?:boosters?|packs?|buste|bustine|sobres)\b)/, ' ') : nb.replace(/ blister carton(?:ne)? /, ' blister '))) return null;
    // « 3 boosters + promo Otaria » : c'est bien ce qu'il y a dans le blister, ou dans le coffret
    const bonus = E.type === 'blister' || /^(?:coffret|tin|upc|spc)$/.test(E.type) && /\b\d+ ?(?:x )?(?:boosters?|packs?|buste|bustine|sobres|boosterpacks?)\b/.test(t2);
    if (!bonus && PROMO.test(t2)) return null;
    if (/\d\+\d/.test(titre || '') || /(?<!\d)\+/.test(bonus ? String(titre || '').replace(/\+[^+]*(promo|coin|pi[eè]ce|m[uü]nze|moneta|moneda)/i, ' ') : titre || '')) return null; // « ETB + figurine » : plus d'un produit pour ce prix
    const ans = E.an && (String(titre || '').match(/\b(?:199|20[0-3])\d\b/g) || []);
    if (ans && ans.length && !ans.some(a => Math.abs(a - E.an) < 2)) return null; // l'année d'une autre version de la boîte
    // Le code d'un autre set chinois ; la display japonaise de 151 n'est pas « Collect 151 », la série chinoise
    if (E.asie && (E.code || E.langue !== 'zh') && (t2.match(/\b(?:(?:cs[a-z]*|cbb|cm)\d(?:\d? \d)?[a-z\d]*|151)c\b/g) || []).some(c => c !== E.code) || E.asie && E.langue !== 'zh' && / collect (?:c )?151 /.test(t2)) return null;
    const langue = E.code && t2.includes(' ' + E.code + ' ') ? 'zh' : langueTitre(titre, E.st && E.st.name, pays, E.pk.map(v => v.affiche), !E.asie); // le code du set chinois dit la langue
    if (E.ecriture && (E.ecriture === 't' ? SIMPLIFIE : TRADITIONNEL).test(t2)) return null;
    if (E.code === '151c' && ['journey', 'hope', 'gathering', 'surprise'].filter(m => dit(m, t2)).length > 1) return null; // laquelle des quatre ?
    // Un produit asiatique se vend sous le même nom que la boîte anglaise : sans langue dans le titre, on ne sait pas laquelle c'est
    if (E.asie ? (langue ? E.langue ? langue !== E.langue : !ASIE[langue] : E.st) : ASIE[langue]) return null;
    if (E.pc !== T_PC.test(t2)) return null;
    // Extension : un de ses noms, et aucune autre
    if (E.st) {
      const codes = codesDe(t2), code = E.st.code;
      if (code && codes.some(c => c !== code)) return null; // le code d'une autre extension, ou de deux à la fois
      if (E.autres === undefined) autresNoms(E, base);
      if (E.longs && E.longs.test(t)) return null;
      let reste = t, vu = false;
      if (E.st.id === 'sv03.5') { vu = / 151 /.test(t); reste = t.replace(/ 151 /g, ' '); }
      else for (const nom of E.siens) if (reste.includes(nom)) { vu = true; reste = reste.split(nom).join(' '); }
      // Le code imprimé suffit, sauf EV10.5, que Foudre Noire et Flamme Blanche partagent ; personne n'écrit « Set de Base » sur un deck
      if (!vu && !(code && codes.includes(code) && !/^sv10\.5/.test(E.st.id)) && !(E.parCode && t2.includes(' ' + E.code + ' ')) && !(E.type === 'deck' && E.setId === 'base1')) return null;
      for (const nom of base.series) reste = reste.split(nom).join('  '); // « Mega Evolution » écrit devant le nom de l'extension
      if (E.autres && E.autres.test(reste)) return null;
      // « Méga-Évolution » est le nom de l'extension et de toute la série : sans le code (ME01), un mot inconnu est presque toujours
      // le nom d'une autre extension, mal écrit, mal traduit ou pas encore sortie (« Méga-Évolution Flammes Fantastiques »)
      if (E.serie && !codes.includes(code) && reste.split(' ').some(m => m && (m === '151' || !COURANT.test(m)) && !plat(E.x.name).includes(' ' + m + ' ') && !E.pk.some(noms => noms.some(k => k.includes(' ' + m + ' ')))
        && !(E.type === 'booster' && base.parNom && base.parNom.has(m)))) return null; // le Pokémon dessiné sur le booster
    }
    // Type de boîte
    const etb = T_ETB.test(t2), dis = T_DISPLAY.test(nb) || E.asie && E.type === 'display' && T_BOITE.test(nb), demi = T_DEMI.test(E.asie ? nb.replace(/\b18(?:er)?\b/g, ' ') : nb), // au Japon et en Chine, une display entière a parfois 18 boosters
      bun = T_BUNDLE.test(nb), upc = T_UPC.test(t2), bli = T_BLISTER.test(nb), tin = T_TIN.test(t2), bb = T_BB.test(t2), deck = T_DECK.test(t2);
    if (E.type === 'etb') { if (!etb || dis && !/\bbox\b/.test(t2) || demi || bun || upc || bli || tin || bb) return null; if (/\bplus\b/.test(t2) !== /\bplus\b/.test(plat(E.x.name))) return null; }
    else if (E.type === 'display') {
      if (!dis || demi || etb || bun || upc || bli || tin || bb || deck || /\b(portfolio|classeur|binder|mini|figur\w*|vide)\b/.test(t2)) return null;
      if (E.asie && (AUTRE_BOITE.test(t2) && !AUTRE_BOITE.test(plat(E.x.name)) || !E.nommes.includes('jumbo') && QUELQUES.test(t2.replace(NUMEROS, ' ')))) return null;
      if (/\benhanced\b/.test(t2) !== /\benhanced\b/.test(plat(E.x.name))) return null;
      if (!E.asie && [...t2.matchAll(PAQUETS)].some(m => +m[1] !== 36)) return null; // 18, 20, 24 boosters : un autre format (au Japon, 30, 20 ou 10)
    }
    else if (E.type === 'demi') { if (!demi || etb || bun || upc || bli || tin || bb) return null; }
    else if (E.type === 'bundle') { if (!bun || etb || upc || bli || tin || bb || deck || /\b36\b/.test(t2) || demi) return null; if (dis && !/\b(boite|box)\b/.test(t2)) return null; }
    else if (E.type === 'upc' || E.type === 'spc') { if (!upc || T_SPC.test(t2) !== (E.type === 'spc') || deck) return null; }
    else if (E.type === 'booster') { if (!T_BOOSTER.test(t2) || (E.cartes ? !new RegExp(`\\b${E.cartes} (?:cartes?|cards?|karten|cartas)\\b`).test(brut(titre).replace(/[^a-z0-9]+/g, ' ')) : TROIS.test(brut(titre).replace(/[^a-z0-9]+/g, ' '))) || etb || dis || demi || bun || upc || bli || tin || bb || deck || /\b(box|boite|coffret|collection|kollektion|collezione|coleccion|carte|card|karte|carta|holo|artset|art set|set (?:de |of )?4|por\w*folio|classeur|binder|album|poster|kit|figur\w*|pins?|portachiavi)\b/.test(t2)) return null; }
    else if (E.type === 'blister') { if (!bli || etb || dis || bun || upc || tin || bb) return null; }
    else if (E.type === 'minitin') { if (!/\bmini\b/.test(t2) || !tin || etb || dis && !E.carton || upc || bb) return null; }
    else if (E.type === 'tin') { if (!tin || /\bmini\b/.test(t2) || etb || dis || upc || bb) return null; }
    else if (E.type === 'bb') { if (!bb || etb || upc || tin || dis && !E.carton) return null; }
    else if (E.type === 'deck') { if (!deck || etb || dis || upc || tin) return null; }
    else if (!(T_COFFRET.test(t2) || E.coffre) || etb || dis || upc || bli || tin && !E.coffre || bb || deck && !T_DECK.test(plat(E.x.name))) return null;
    // Un classeur vide n'est pas le coffret qui contient un classeur
    if (E.classeur && (!/\b(collection|kollektion|collezione|coleccion|coffret|boosters?|packs?|v ?union)\b/.test(t2) || /\b(ultra pro|vault ?x|pochettes?|poches|pockets?|personnalis\w*|taschen|tasche)\b/.test(t2))) return null;
    // « 3 boosters » n'est pas un booster ; un tripack en a bien trois
    if (E.paquets && [...nb.replace(CODE, ' ').replace(/ 151 /g, ' ').matchAll(PAQUETS)].some(m => +m[1] !== E.paquets)) return null;
    for (const m of E.mots) if (!m[1].test(t2)) return null;
    if (E.exige.some(l => !l.some(f => f(t2, t))) || E.refuse.some(f => f(t2, t))) return null;
    if (E.carton && !LOT.test(t2) && (E.type === 'display' || E.type === 'demi' || !/\b(display|presentoir)\b/.test(t2))) return null;
    if (E.serieNo && !t.includes(' serie ' + E.serieNo + ' ') || E.annee && !t.includes(' ' + E.annee + ' ')) return null;
    if (E.volume) { const vus = volumes(E, t2); if (!vus.length || vus.some(v => v !== E.volume)) return null; }
    for (const noms of E.pk) if (!noms.some(n => t.includes(n))) return null;
    if (E.pk.length && E.mega && !/\b(mega|m|me ?0?\d)\b/.test(t2)) return null;
    if (E.lettre) {
      const vues = (t2.match(/ [xyz](?= )/g) || []).map(m => m.trim());
      if (vues.length ? !vues.includes(E.lettre) || vues.length > 1 && new Set(vues).size > 1 : E.type === 'tin' || E.type === 'coffret') return null; // les deux existent dans ce format
    }
    // Deux versions de la même boîte (« Lucario » et « Gardevoir »), ou plusieurs boîtes ensemble : un autre Pokémon dans le titre
    if (E.pk.length && base.parNom) {
      const lus = t.trim().split(' '); let autre = null;
      for (let i = 0; i < lus.length; i++) for (const k of [lus.slice(i, i + 2).join(' '), lus[i]]) {
        const v = base.parNom.get(k); if (!v) continue;
        if (!E.pk.includes(v) && (E.type !== 'minitin' || autre && autre !== v)) return null; // deux Pokémon sont dessinés sur une mini-tin
        if (!E.pk.includes(v)) autre = v;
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
    const fig = E.asie && boiteFig(E.x.name); if (fig) return fig[2] ? 'Pokemon Dream Painting ' + fig[2] : 'Pokemon 30th (Charizard, Dracaufeu, Glurak) (Figure, Figurine) Box';
    const lg = SITE_LANGUE[site] || 'en', st = E.st;
    const net = s => s.replace(/[:()]/g, ' ').replace(/[ᵉ°º]\.?/g, 'e').replace(/&/g, ' ').replace(/\s+/g, ' ').trim();
    const ou = l => { const u = [...new Set(l.filter(Boolean))]; return u.length > 1 ? `(${u.join(', ')})` : u[0] || ''; };
    let noms = [];
    if (st) noms = st.id === 'sv03.5' ? ['151'] : st.id === '30th' ? ['30th', { fr: '30 ans', de: '30 Jahre', it: '30 anni', es: '30 aniversario' }[lg]] : [net(st.name.en), net(st.name[lg] || '')];
    const base1 = E.type === 'deck' && E.setId === 'base1', enLangue = c => (typeof c === 'string' ? c : c[lg] || c.en), extra = E.q.map(enLangue);
    const type = E.pc ? 'Pokemon Center' : enLangue(LETTRES[E.type === 'demi' ? 'display' : E.type === 'blister' && E.paquets === 1 ? 'pochette' : E.type]);
    const pk = E.pk.map(v => ou([v.affiche && v.affiche.en, v.affiche && v.affiche[lg]]));
    // Les mots du nom que le titre doit avoir, écrits comme dans le nom ; et « GX », « VMAX »… pour un coffret sans extension
    const ecrits = new Map(net(E.x.name).split(/[^\p{L}\p{N}'’]+/u).map(m => [plat(m).trim(), m.replace(/['’]s?$/, '')])), propres = E.seul ? E.nommes.map(m => ecrits.get(m) || m) : [];
    // « 151 Surprises » : le vendeur écrit souvent « Surprise », qu'eBay ne cherche pas tout seul
    const accords = propres.map((m, i) => (E.langue === 'zh' && m.toLowerCase() === E.nommes[i] + 's' && !/(?:ss|oes)$/i.test(m) ? ou([m, m.slice(0, -1)]) : m));
    // Un set chinois : son nom, ou son code (« (Brilliant Fantasy, CSV8C) »)
    const code = E.sigle.toUpperCase(), jumbo = m => /^jumbo$/i.test(m); if (E.parCode && st) noms.push(code);
    const dits = l => (E.parCode && !st && l.length ? [ou([l.filter(m => !jumbo(m)).join(' '), code]), ...l.filter(jumbo)] : l);
    const suffixe = !st && E.suffixe && !extra.some(m => /union/i.test(m)) ? { vunion: 'V-Union', lvx: 'LV.X' }[E.suffixe] || E.suffixe : '';
    // le mot du coffret suffit quand il est précis (« Poster », « Classeur »)
    const mots = E.type === 'coffret' ? (extra.length ? extra : [type]) : E.type === 'deck' ? [...extra, type] : [type];
    const v = E.volume, numero = E.serieNo ? `(Series ${E.serieNo}, Serie ${E.serieNo})` : v ? ou([v, 'V' + v, 'Vol' + v, code]) : E.annee, seul = !st && !pk.length && !extra.length && !propres.length ? net(E.x.name) : '';
    let q = [!st || st.id === 'sv03.5' || SERIES.has(st.id) || base1 ? 'Pokemon' : '', base1 ? '' : ou(noms), seul, ...pk, suffixe, ...dits(accords), ...(seul ? [] : mots), numero, E.langue === 'zh' ? ou(['Chinese', { fr: 'Chinois', de: 'Chinesisch', it: 'Cinese', es: 'Chino' }[lg], 'CHN', code]) : E.langue === 'ko' ? '(Korean, Coreen)' : E.asie && st ? '(Japanese, Japonais, JP)' : ''].filter(Boolean).join(' ');
    if (q.length > 100) q = [!st ? 'Pokemon' : '', ou([noms[0]]), ...pk, ...dits(propres), ...mots, v && numero].filter(Boolean).join(' ');
    if (q.length > 100) q = [!st ? 'Pokemon' : '', noms[0], ...E.pk.map(v => v.affiche.en), ...propres].filter(Boolean).join(' ');
    return q.slice(0, 100);
  }

  /* Un quart des annonces d'Allemagne et d'Italie ne disent pas leur port vers ici. Pour les comparer aux autres, on compte ce que
     demandent les autres vendeurs (médianes de 2 700 annonces, 23/12/2026 : du même pays, puis d'un autre) pour un booster, une
     petite boîte, une grande. Ce chiffre ne sert qu'à choisir : à l'écran, c'est « + port ». */
  const PORTS = [[3, 11], [4, 15], [5, 17]], TAILLE = { booster: 0, blister: 0, minitin: 0, bundle: 1, tin: 1, bb: 1, deck: 1 };
  const portEstime = (E, pays, moi) => PORTS[TAILLE[E.type] == null ? 2 : TAILLE[E.type]][pays === moi ? 0 : 1];

  /* Les annonces à montrer, de vendeurs différents. D'abord les vendeurs bien notés (98 % d'avis positifs, 50 avis), puis 95 % et
     10 avis ; les autres seulement s'il n'y a personne d'autre. À confiance égale, la moins chère avec le port (total). Une place est
     gardée pour la moins chère dans ma langue ; deux lignes dans la même langue étrangère n'apprennent rien. Une annonce bien plus
     chère que la meilleure non plus. */
  const confiance = av => (av && av.n >= 50 && av.pc >= 98 ? 1 : av && av.n >= 10 && av.pc >= 95 ? 2 : 3);
  // Mal noté, ou presque inconnu et trop beau pour être vrai
  const louche = (av, prix, cote) => (av && av.n >= 4 && av.pc < 95) || (!(av && av.n >= 10) && prix < cote * .7);
  function choisir(l, places, langue) {
    const surs = l.filter(o => confiance(o.av) < 3), tri = (surs.length ? surs : [...l]).sort((a, b) => confiance(a.av) - confiance(b.av) || a.total - b.total), pris = [];
    const prendre = (o, max) => { if (o && pris.length < places && (!max || o.total <= pris[0].total * max) && !pris.some(y => y === o || y.v && y.v === o.v)) pris.push(o); };
    prendre(tri[0]); prendre(tri.find(o => o.langue === langue));
    for (const o of tri) if (confiance(o.av) === 1 && (o.langue === langue || !pris.some(y => y.langue === o.langue))) prendre(o, 1.6);
    for (const o of tri) prendre(o, 1.3); return pris;
  }

  /* Booster vintage vendu à l'unité (26/12/2026, Jérémie : jamais de booster à l'unité, on peut le peser avant de le vendre ; sauf un vintage cher
     dont l'annonce dit le poids). Renvoie null, ou { poids: 'lourd' | 'leger' | '', g, note } : ce que le titre affirme. « Lourd ? », « non
     pesé », « possible heavy » n'affirment rien. */
  const LOURD = /\b(heavy|lourde?|schwer\w*|pesante|pesado)\b/g, LEGER = /\b(light|leger|leicht\w*|leggero?|leggera|ligero)\b/g, PESE = /\b(pesee?|weighed|gewogen|pesat[ao])\b/g;
  const PAS_PESE = /\b(non|not|pas|nicht|no|sin|jamais|never|nie|mai) (?:ete |been |stat[ao] )?(?:pes\w*|weigh\w*|gewogen)|\bun(?:weighed|gewogen)\b|\?|\b(possib\w*|peut etre|maybe|vielleicht|moglich\w*|forse|quizas?|likely|probabl\w*|wahrscheinlich)\b/;
  const GRAMMES = /\b(\d\d)[.,](\d{1,3}) ?g(?:r|rams?|rammes?|ramm|rammi|ramos)?\b/g, NOTE = /\b(psa|cgc|bgs|pca) ?(10|[1-9](?:[.,]5)?)\b/g;
  function poidsDit(titre) {
    const t = brut(titre).replace(/[-_/|!]/g, ' ').replace(/ +/g, ' '), n = [...t.matchAll(NOTE)][0], note = n ? n[1].toUpperCase() + ' ' + n[2].replace(',', '.') : '';
    const sur = !PAS_PESE.test(t), l = sur && t.search(LOURD) >= 0, p = sur && t.search(LEGER) >= 0, m = sur && [...t.matchAll(GRAMMES)][0], g = m ? +(m[1] + '.' + m[2]) : 0, pese = l !== p || !(l && p) && (t.search(PESE) >= 0 && sur || g > 15 && g < 30);
    if (!pese && !note || l && p) return null;
    // Le reste du titre se lit ensuite comme celui de n'importe quel booster
    return { poids: l ? 'lourd' : p ? 'leger' : '', pese, g: g > 15 && g < 30 ? g : 0, note, titre: t.replace(NOTE, ' ').replace(GRAMMES, ' ').replace(LOURD, ' ').replace(LEGER, ' ').replace(PESE, ' ').replace(/\b(?:very|super|tres|ultra) (?= |$)/g, ' ') };
  }

  G.CallItTitres = { poidsDit, plat, compter, especes, preparer, extensionDe, exigences, voisins, distinguer, lire, plausible, bornes, requete, langueTitre, confiance, louche, choisir, portEstime };
  if (typeof render !== 'function') return;

  /* ---------- 4. Dans l'appli : les prix côte à côte ---------- */
  // Dans l'Union européenne, on regarde les vendeurs des autres pays (ni douane ni taxe en plus) ; ailleurs, ceux du pays
  const UE = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT MC NL PL PT RO SK SI ES SE'.split(' '));
  const marches = () => { const c = S.country, ici = (COUNTRY[c] || COUNTRY.FR).ebay; return [...new Set([ici, ...(UE.has(c) ? ['fr', 'de', 'it', 'es'] : c === 'CA' ? ['com'] : [])])].slice(0, 5); };
  /* Une boîte chinoise vendue depuis la Chine, quand elle revient moins cher tout compris (Jérémie, 25/12/2026). eBay met déjà la TVA dans le
     prix. L'Union ajoute depuis 2026 une taxe de 3 € (juillet) et des frais de 2 € (novembre) par produit, que le vendeur paie parfois : on les
     compte toujours, et on l'écrit. Au-dessus de 150 €, TVA et douane se paient à la livraison, sans qu'on sache combien : rien n'est montré. */
  const PRECOMMANDE = /pr[eé][\s-]?(?:order|commande|ordine|venta)|vorbestell/i; // depuis la Chine, des semaines de plus à attendre
  const CHINE = 'CN', LOIN_MAX = 150, douane = () => (UE.has(S.country) ? 5 : 0), deLoin = E => E.langue === 'zh' && (UE.has(S.country) || S.country === 'GB');
  const nomPays = c => { try { return c && new Intl.DisplayNames([LOCALE], { type: 'region' }).of(c) || ''; } catch (e) { return ''; } };
  const origine = o => (o.taxe ? F('{0}, douane ≈ {1}', nomPays(o.pays), money(Math.ceil(toUser(o.taxe) - 1e-9), userCur(), 0)) : nomPays(o.pays));
  const vendDepuis = pays => !pays || (UE.has(S.country) ? UE.has(pays) : pays === S.country || S.country === 'CA' && pays === 'US');
  // Lire des centaines de titres prend du temps sur un petit téléphone : par morceaux de quelques millisecondes, l'écran reste fluide
  const souffler = () => new Promise(f => setTimeout(f));
  let BASE = null, baseP = null;
  const paquets = async (l, n, f) => { let t0 = performance.now(); for (let i = 0; i < l.length; i += n) { f(l.slice(i, i + n)); if (performance.now() - t0 > 6) { await souffler(); t0 = performance.now(); } } };
  const preparerTout = () => baseP || (baseP = (async () => {
    const par = new Map(), pokemon = new Map();
    await paquets(CARDS, 400, l => compter(par, l)); await paquets([...par], 100, l => especes(new Map(l), pokemon)); await souffler();
    BASE = preparer(DB.sets.filter(s => s.reg === 'en'), pokemon); await souffler();
  })());
  const setDe = id => (id && DB.sets.find(s => s.id === id)) || null;
  // « 151 » : nom trop court pour sealSet() (app.js), qui le laisse sans extension
  const range = x => (/^151\b/.test(x.name) ? { ...x, set: setDe('sv03.5') } : x), nom = x => (UI === 'fr' ? sealNom(range(x)).replace(/(\S): /g, '$1\u00a0: ') : sealNom(range(x)));
  const maj = s => (/^eBay/.test(s) ? s : s.replace(/^./, c => c.toUpperCase()));

  /* Ce que le titre d'une annonce doit dire de ce produit, et ce qui le distingue de ses voisins du catalogue */
  const SUS = new Map(), coteDe = x => sPrice(x) || 0;
  async function savoir(x) {
    if (SUS.has(x.id)) return SUS.get(x.id);
    const exiger = y => exigences(y, extensionDe(y.name, BASE), BASE), E = exiger(x), l = [];
    await paquets(voisins(x, E, SEALED.items), 1, ([y]) => l.push([exiger(y), coteDe(y)]));
    SUS.set(x.id, distinguer(E, l, coteDe(x))); return E;
  }

  const DEVISE = { 'co.uk': 'GBP', com: 'USD', ca: 'CAD', 'com.au': 'AUD', ch: 'CHF', pl: 'PLN' }; // les autres eBay : l'euro
  function lireEbay(x, E, encheres, sites = marches()) {
    const p = new URLSearchParams({ p: S.country }); if (encheres) p.set('e', 1); if (deLoin(E) && sites[0] === marches()[0]) p.set('de', CHINE);
    for (const m of sites) { p.append('m', m); p.append('q', requete(E, m)); p.append('b', bornes(E, coteDe(x), DEVISE[m] ? rate(DEVISE[m]) : 1)); }
    return Promise.race([fetch(SHARE_API + '/api/ebay/scelle?' + p).then(r => (r.ok ? r.json() : null)).catch(() => null), new Promise(f => setTimeout(f, 9000, null))]);
  }
  // Relire chaque titre : les annonces à prix fixe, puis les enchères (leur prix du moment ne dit rien de la boîte)
  async function relire(E, d, cote) {
    const vus = new Set(), offres = new Map(), encheres = []; let t0 = performance.now();
    const pause = async () => { await souffler(); t0 = performance.now(); };
    for (const s of (d && d.sites) || []) for (const a of s.annonces) {
      if (performance.now() - t0 > 5) await pause();
      if (vus.has(a.id)) continue; if (s.de ? a.pays !== s.de || PRECOMMANDE.test(a.t) : !vendDepuis(a.pays)) continue;
      const lu = lire(a.t, E, BASE, a.pays); if (lu || !E.asie) vus.add(a.id); // un titre traduit par eBay n'est pas toujours compris : celui d'origine, sur un autre eBay, peut l'être
      const prix = lu && enEur(a.p, a.d); if (!lu || !plausible(E, a.t, prix, cote) || louche(a.av, prix, cote) || !cote && confiance(a.av) > 2 || s.de && (prix > LOIN_MAX || confiance(a.av) > 2)) continue;
      const port = a.l == null ? null : enEur(a.l, a.d), n = confiance(a.av), nb = a.av ? a.av.n : 0;
      // Au même prix, dans la même langue et aussi bien notés : deux lignes pareilles n'apprennent rien, on garde le vendeur le plus connu
      const taxe = s.de ? douane() : 0, k = [s.site, s.de, lu.langue, Math.ceil(prix), port == null ? '' : Math.ceil(port), n > 2 ? '' : a.pro ? 'pro' : a.av.pc.toFixed(1)].join(), avant = offres.get(k); if (avant && avant.nb >= nb) continue;
      offres.set(k, { id: a.id, site: s.site, langue: lu.langue, prix, port, total: prix + (port == null ? portEstime(E, a.pays, S.country) : port) + taxe, taxe, pays: a.pays, loin: !!s.de, pro: a.pro, av: a.av, nb, v: a.v, a1: a.a1 || null, a2: a.a2 || null, of: a.of, u: a.u, im: a.im });
    }
    for (const a of (d && d.encheres) || []) {
      if (performance.now() - t0 > 5) await pause();
      const lu = vendDepuis(a.pays) && lire(a.titre, E, BASE, a.pays); if (lu && !louche(a.vendeur, Infinity, cote)) encheres.push({ ...a, langue: lu.langue });
    }
    return { E, offres: [...offres.values()], encheres, sites: ((d && d.sites) || []).filter(s => !s.de).map(s => s.site), muet: !d, enCours: {} };
  }
  /* L'eBay où cette langue se vend le plus. Quand beaucoup d'appels du jour sont partis, le serveur ne lit que l'eBay de l'utilisateur
     (calme, cloudflare/ebay.js) : ceux des autres langues sont demandés un par un, quand on touche leur bouton (« Voir »). */
  const CHEZ = { fr: 'fr', de: 'de', it: 'it', es: 'es' }, aLire = (lu, l) => (!lu.muet && marches().includes(CHEZ[l]) && !lu.sites.includes(CHEZ[l]) ? CHEZ[l] : '');
  function completer(x, lu, l) {
    const site = aLire(lu, l); if (!site || lu.enCours[site]) return lu.enCours[site];
    return (lu.enCours[site] = (async () => {
      const d = await lireEbay(x, lu.E, false, [site]), plus = d && await relire(lu.E, d, coteDe(x)); delete lu.enCours[site]; if (!plus) return;
      lu.sites.push(site); lu.offres.push(...plus.offres.filter(o => !lu.offres.some(y => y.id === o.id))); // la même annonce sort sur plusieurs eBay
    })());
  }
  // Gardé dix minutes (les enchères bougent) ; si eBay n'a pas répondu, la prochaine ouverture redemande
  const LUES = new Map(), cleDe = (x, encheres) => x.id + S.country + (encheres ? 'e' : '');
  const deja = (x, encheres) => { const v = LUES.get(cleDe(x, encheres)); return v && Date.now() - v.le < 6e5 ? v : null; }, dejaLu = (x, encheres) => (deja(x, encheres) || {}).lu;
  function annonces(x, encheres) {
    const v = deja(x, encheres), k = cleDe(x, encheres); if (v) return v.p; const f = { le: Date.now(), lu: null }; LUES.set(k, f);
    return (f.p = (async () => {
      await preparerTout(); const E = await savoir(x), d = E.flou ? null : await lireEbay(x, E, encheres), lu = await relire(E, d, coteDe(x)); await completer(x, lu, codeDe(S.nameLang));
      if (d || E.flou) f.lu = lu; else LUES.delete(k); return lu;
    })().catch(e => { console.error(e); LUES.delete(k); return { E: null, offres: [], encheres: [], sites: [], muet: true }; }));
  }

  /* ---------- 5. Les lignes ---------- */
  // Petit écran : deux annonces dans la boutique, pour garder le produit bien visible au-dessus
  const PLACES = () => (innerHeight < 720 ? 2 : 3);
  const DITE = { 'zh-tw': 'zh', 'zh-cn': 'zh', th: 'id' }, nomLangue = l => (l === 'zh' ? tr('Chinois') : l && l !== 'id' && LANG[l] ? tr(LANG[l].name) : ''); // « id » : thaï ou indonésien, le titre ne dit pas toujours lequel
  // La langue en drapeau, comme partout (règle du 28/12/2026). « zh » et « id » : deux écritures, deux pays, et le titre de l'annonce ne le
  // dit pas : celui du produit (x) quand on le connaît, sinon le mot reste
  const drapeau = (l, x) => { if (typeof LANG_FLAG === 'undefined' || typeof langueH !== 'function') return ''; const p = x && typeof sealedLangDite === 'function' ? sealedLangDite(x) : '', c = LANG_FLAG[l] ? l : p && DITE[p] === l ? p : ''; return c ? langueH(c) : ''; };
  const chezEbay = o => {
    const dom = o.site === 'befr' ? 'be' : o.site;
    const note = confiance(o.av) < 3 ? '★ ' + (Math.round(o.av.pc * 10) / 10).toLocaleString(LOCALE) + ' %' : '', qui = !note ? tr('peu d’avis') : o.pro ? tr('vendeur pro') : note;
    return { nom: o.site === marches()[0] ? 'eBay' : 'eBay.' + dom, sous: [nomLangue(o.langue), qui, o.loin ? origine(o) : ''], taxe: o.taxe, pays: o.pays, prix: o.prix, port: o.port, total: o.total, lien: ebayLink(o.u), im: o.im, note, peu: confiance(o.av) === 3, lg: o.langue };
  };
  const rechercheEbay = (x, E, suite = '') => ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(E ? requete(E, marches()[0]) : x.name)}${suite}`);
  /* Cardmarket. Dans la boutique : l'offre la moins chère du guide de prix du jour ; loin sous le prix moyen, c'est rarement la même
     boîte en bon état. Sur la fiche, ces deux prix sont déjà écrits plus haut, et ils valent pour toutes les langues : la ligne ouvre
     les offres dans la langue choisie. */
  const basSur = x => (x.low >= (sCote(x) || 0) * .6 && x.low) || null;
  function chezCardmarket(x, lang) {
    const lien = { url: `https://www.cardmarket.com/${UI}/Pokemon/Products?idProduct=${x.id}${CM_LANG[lang] ? '&language=' + CM_LANG[lang] : ''}`, partner: false }, voir = tr('Voir les offres');
    if (lang) return { nom: 'Cardmarket', sous: [], voir, lien };
    const bas = basSur(x); return { nom: tr('Toutes langues'), sous: ['Cardmarket', !bas && sCote(x) ? tr('prix moyen') : ''], prix: bas || sCote(x), des: !!bas, voir, lien };
  }
  // Le prix tel qu'il s'écrit, sans centimes à partir de 10 (prixAff, app.js) : le port qui suit aussi
  const ecrit = o => (o.prix ? prixAff(o.prix) : 1e9);
  const port = o => (o.port == null ? tr('+ port') : !o.port ? tr('port offert') : F('+ {0} de port', ecrit(o) >= 10 ? money(Math.ceil(toUser(o.port) - 1e-9), userCur(), 0) : eur(o.port)));
  // Le drapeau devant le nom de la langue (boutique : une ligne par langue), ou à sa place quand elle n'est qu'une précision sous « eBay »
  const ligne = (o, x) => { const d = drapeau(o.lg, x), n = d && nomLangue(o.lg), sous = o.sous.filter(Boolean), dit = d && o.nom !== n && sous[0] === n; return `<a class="oa-l" href="${esc(o.lien.url)}" target="_blank" rel="noopener${o.lien.partner ? ' sponsored' : ''}"><span class="oa-q"><b>${d && o.nom === n ? d + ' ' : ''}${esc(o.nom)}</b><span>${dit ? d + ' ' + esc(maj(sous.slice(1).join(', '))) : esc(maj(sous.join(', ')))}</span></span>
    <span class="oa-p"><b class="${o.prix ? 'num' : 'oa-voir'}">${o.prix ? (o.des ? F('dès {0}', eur(o.prix)) : eur(o.prix)) : esc(o.voir)}</b>${o.prix ? ` <small>${esc(port(o))}</small>` : ''}<span>${esc(tr(o.lien.partner ? 'Lien partenaire' : 'Lien sans commission'))}</span></span></a>`; };
  const vide = n => Array.from({ length: n }, () => '<div class="oa-l oa-vide" aria-hidden="true"><span class="oa-q"><b></b><span></span></span><span class="oa-p"><b></b><span></span></span></div>').join('');

  /* Chercher ailleurs : le nom du produit et le pays sont déjà remplis. De simples liens, rien n'est lu ni recopié chez eux.
     Sur la fiche (lang), dans la langue choisie, et avec toutes les annonces eBay (ebay). */
  function ailleurs(x, lang, ebay) {
    const n = !lang || lang === UI ? nom(x) : x.name + (lang === 'en' ? '' : ' ' + EBAY_WORD[lang]), q = /^pok[eé]mon\b/i.test(n) ? n : 'Pokémon ' + n, st = sealSet(range(x)), pays = S.country === 'GB' ? 'uk' : S.country.toLowerCase();
    // Amazon : seulement les produits de moins de trois ans, encore vendus neufs partout. udm=28 : l'onglet Shopping de Google
    const recent = ((st && st.date) || x.added || '') > new Date(Date.now() - 3 * 31557600000).toISOString().slice(0, 10), am = recent && window.CallItRevenus && CallItRevenus.shopLink('amazon', q);
    const l = [ebay && { nom: 'eBay', ...ebay }, am && { nom: 'Amazon', ...am }, { nom: 'Google', url: `https://www.google.com/search?udm=28&q=${encodeURIComponent(q)}&gl=${pays}&hl=${UI}` }].filter(Boolean);
    const deux = l.filter(o => o.partner).length > 1; // « eBay, Amazon (liens partenaires) ou Google »
    const liens = l.map((o, i) => `<a href="${esc(o.url)}" target="_blank" rel="noopener${o.partner ? ' sponsored' : ''}">${o.nom}</a>` + (o.partner && !(deux && l[i + 1].partner) ? ` (${esc(deux ? tr('liens partenaires') : linkTag(o))})` : ''));
    const phrase = [() => F('Chercher aussi sur {0}', '{0}'), () => F('Chercher aussi sur {0} ou {1}', '{0}', '{1}'), () => F('Chercher aussi sur {0}, {1} ou {2}', '{0}', '{1}', '{2}')][l.length - 1]();
    return `<p class="oa-plus">${esc(phrase).replace(/\{(\d)\}/g, (m, i) => liens[i])}</p>`;
  }

  // Du moins cher au plus cher, douane comprise ; à prix écrit égal, le moins de port d'abord, et eBay devant Cardmarket
  const parPrix = (a, b) => ecrit(a) + (a.taxe || 0) - ecrit(b) - (b.taxe || 0) || (a.total || 1e9) - (b.total || 1e9);
  /* Une boîte française et une boîte italienne n'ont pas le même prix : « à partir de » se dit langue par langue, la mienne d'office, puis
     l'anglais, ou le japonais pour un produit asiatique (Jérémie, 24/12/2026 : « à partir de ... dans la langue, et dans la langue du mec
     directement aussi ou anglais ou jap »). C'est toujours la première des annonces qu'on montrerait dans cette langue. */
  const codeDe = l => DITE[l] || l, deuxieme = x => (x.asia ? 'ja' : 'en');
  // Trois vendeurs de Chine : le dernier laisse sa place au moins cher d'Europe, sans douane et plus vite livré
  function enLangueDe(offres, code) {
    const l = offres.filter(o => o.langue === code), pris = choisir(l, 3, code), ici = pris.length > 1 && pris.every(o => o.loin) && choisir(l.filter(o => !o.loin), 1, code)[0];
    if (ici && confiance(ici.av) < 3) pris[pris.length - 1] = ici;
    return pris.map(chezEbay).sort(parPrix);
  }
  // Rien dans la langue choisie : l'anglais (ou le japonais), sinon la langue la moins chère des autres
  const langueTrouvee = (x, offres, code) => [code, deuxieme(x), ...offres.filter(o => o.langue).sort((a, b) => (confiance(a.av) === 3) - (confiance(b.av) === 3) || a.prix - b.prix).map(o => o.langue)].find(c => offres.some(o => o.langue === c));
  // Dans la boutique : une ligne par langue, puis Cardmarket, qui a un seul prix pour toutes. Aucune annonce sûre : la recherche eBay, sans prix
  function enBoutique(x, { E, offres }) {
    const codes = [...new Set(offres.map(o => o.langue))].filter(Boolean), tete = Object.fromEntries(codes.map(c => [c, enLangueDe(offres, c)[0]])), mienne = codeDe(S.nameLang);
    const suite = codes.filter(c => c !== mienne && c !== deuxieme(x)).sort((a, b) => tete[a].peu - tete[b].peu || parPrix(tete[a], tete[b]));
    let l = [...new Set([mienne, deuxieme(x), ...suite])].filter(c => tete[c]).slice(0, PLACES()).map(c => ({ ...tete[c], nom: nomLangue(c) || tr('Autre langue'), sous: [tete[c].nom, tete[c].sous[1]], des: true }));
    if (!l.length) l = choisir(offres, 1).map(chezEbay); // des annonces, mais aucune ne dit sa langue
    if (!l.length) l = [{ nom: 'eBay', sous: [], voir: tr('Voir les annonces'), lien: rechercheEbay(x, E, '&LH_BIN=1') }];
    return [...l, chezCardmarket(x)].map(o => ligne(o, x)).join('');
  }
  // Sur la fiche : la langue choisie juste au-dessus. Rien dans cette langue : on le dit, puis les annonces dont le prix est sous la photo
  function surFiche(x, lu, lang) {
    const { E, offres, encheres } = lu, code = codeDe(lang), c = langueTrouvee(x, offres, code), dedans = c === code, recherche = rechercheEbay(x, E);
    const l = c ? enLangueDe(offres, c).map(o => ({ ...o, sous: o.sous.slice(dedans ? 1 : 0) })) : choisir(offres, 3).map(chezEbay).sort(parPrix);
    const rien = l.length && !dedans && !aLire(lu, code) ? `<p class="oa-rien">${esc(F('Aucune annonce en {0} pour l’instant.', langNames([lang])[0]))}</p>` : '';
    return `<div class="oa-ls">${rien}${[...(l.length ? l : [{ nom: 'eBay', sous: [], voir: tr('Voir les annonces'), lien: recherche }]), chezCardmarket(x, lang)].map(o => ligne(o, x)).join('')}</div>
      ${ebayEncheres(encheres.filter(o => (!o.langue || o.langue === code) && Date.parse(o.fin) > Date.now()).slice(0, 3))}${ailleurs(x, lang, l.length && recherche)}`;
  }
  /* Boosters vintage pesés ou gradés : les enchères, puis l'achat direct. Seulement les vendeurs bien notés (98 % d'avis positifs, 50 avis) : à
     plusieurs centaines d'euros, un inconnu n'est jamais montré, même s'il est le seul. Un seul eBay lu : deux appels. */
  const VINTAGE = { avant: '2012', cote: 100 };
  const vintage = x => { const st = x.catFr === 'Boosters' && !x.asia && !/\(\d+ Cards?\)/i.test(x.name) && coteDe(x) >= VINTAGE.cote && sealSet(x); return !!st && !!st.date && st.date < VINTAGE.avant; };
  const PESES = new Map(), pesesLus = x => { const v = PESES.get(x.id + S.country); return v && Date.now() - v.le < 6e5 ? v.l : null; };
  async function lirePeses(x) {
    const deja = pesesLus(x); if (deja) return deja;
    await preparerTout(); const E = await savoir(x), cote = coteDe(x), site = marches()[0], d = await lireEbay(x, E, true, [site]); if (!d) return null;
    const vus = new Map(), garder = (titre, av, pays, f) => {
      const w = confiance(av) === 1 && vendDepuis(pays) && poidsDit(titre), lu = w && lire(w.titre, E, BASE, pays); if (!lu) return null;
      return { ...w, titre, av, langue: langueTitre(titre, E.st.name, pays, [], true), ...f }; // lu dans le titre d'origine : « DE » y est en majuscules
    };
    const encheres = (d.encheres || []).map(a => garder(a.titre, a.vendeur, a.pays, { prix: a.prix, devise: a.devise, fin: a.fin, n: a.encheres, url: a.url, im: a.image, v: a.url })).filter(o => o && Date.parse(o.fin) > Date.now());
    const direct = d.sites.flatMap(s => s.annonces).map(a => { const eu = enEur(a.p, a.d); return plausible(E, a.t, eu, cote) ? garder(a.t, a.av, a.pays, { prix: a.p, devise: a.d, eur: eu, port: a.l == null ? null : enEur(a.l, a.d), url: a.u, im: a.im, v: a.v }) : null; }).filter(Boolean).sort((a, b) => a.eur - b.eur)
      .filter(o => { const n = vus.get(o.v) || 0; vus.set(o.v, n + 1); return n < 2; }); // deux annonces par vendeur : un seul remplissait la liste
    // Un de chaque sorte à son tour (lourd, léger, gradé, pesé sans dire plus) : les moins chers sont tous légers
    const sortes = new Map(); for (const o of direct) { const k = o.note ? 'note' : o.poids; if (!sortes.has(k)) sortes.set(k, []); sortes.get(k).push(o); }
    const un = encheres.slice(0, 3), pris = []; for (let i = 0; i < direct.length; i++) for (const s of sortes.values()) if (s[i] && un.length + pris.length < 6) pris.push(s[i]);
    const l = [...un, ...pris.sort((a, b) => a.eur - b.eur)]; PESES.set(x.id + S.country, { le: Date.now(), l }); return l;
  }
  function lignePesee(o) {
    const l = ebayLink(o.url), g = o.g ? o.g.toLocaleString(LOCALE) + ' g' : '', dit = [o.note, o.poids ? tr(o.poids === 'lourd' ? 'Lourd' : 'Léger') : o.pese ? tr('Pesé') : '', g].filter(Boolean).join(' · ');
    return `<a class="fc-ench-l" href="${esc(l.url)}" ${ebayRel(l)} title="${esc(o.titre + ebayAvisT(o.av))}">${o.im ? `<img src="${esc(o.im)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="fc-ebay-noimg"></span>'}
      <span class="fc-ench-t"><span class="pz-dit">${esc(dit)}</span><span class="fc-ench-titre">${esc(o.titre)}</span><span class="small">${drapeau(o.langue) ? drapeau(o.langue) + ' ' + esc(ebayAvis(o.av)) : esc([nomLangue(o.langue), ebayAvis(o.av)].filter(Boolean).join(' · '))}</span></span>
      <span class="fc-ench-p"><b>${esc(prixEn(o.prix, o.devise))}</b>${o.fin ? `<span class="fc-ebay-reste" data-fin="${esc(o.fin)}">${esc(ebayReste(o.fin))}</span><span class="small">${esc(F(o.n > 1 || (!o.n && UI !== 'fr') ? '{0} enchères' : '{0} enchère', o.n))}</span>` : `<span class="small">${esc(tr('Achat direct'))}</span><span class="small">${esc(port({ prix: o.eur, port: o.port }))}</span>`}</span></a>`;
  }
  const corpsPeses = l => (l && l.length ? `<div class="fc-ench">${l.map(lignePesee).join('')}</div><p class="oa-plus">${esc(tr('Poids annoncé par le vendeur. Lourd : sans doute une holo. Léger : sans doute pas.'))}${ebayLink(l[0].url).partner ? ' ' + esc(tr('Liens partenaires')) + '.' : ''}</p>`
    : `<p class="oa-rien">${esc(tr(l ? 'Aucun booster pesé ou gradé chez un vendeur bien noté pour l’instant.' : 'eBay ne répond pas'))}</p>`);
  const enAttente = (x, lang) => `<div class="oa-ls" aria-busy="true">${vide(3)}${ligne(chezCardmarket(x, lang))}</div>`;
  const prixLangue = (lu, l) => { const o = lu && enLangueDe(lu.offres, codeDe(l))[0]; return o ? F('dès {0}', eur(o.prix)) : !lu || lu.muet ? '' : aLire(lu, l) ? tr('Voir') : '—'; };
  // La mienne d'abord, puis celles qui ont un prix, celles à chercher, et à la fin celles qui n'ont rien
  const rang = (lu, l) => (!lu || lu.muet || enLangueDe(lu.offres, codeDe(l)).length ? 0 : aLire(lu, l) ? 1 : 2);
  const ordre = (lu, langs) => [langs[0], ...langs.slice(1).sort((a, b) => rang(lu, a) - rang(lu, b))];
  // Sous la photo : le prix de départ dans la langue choisie, la première des annonces d'en bas. Aucune ne dit sa langue : la moins chère
  // d'eBay ou de Cardmarket. Dessous, une seule ligne : le site, ou la langue du produit si ce n'est pas celle choisie (26/12/2026, Jérémie :
  // « toutes langues, sur Cardmarket, c'est pas de trop ? »)
  function depart(x, lu, lang) {
    if (!lu) return ['', ''];
    const c = langueTrouvee(x, lu.offres, codeDe(lang)), o = (c ? enLangueDe(lu.offres, c) : choisir(lu.offres, 3).map(chezEbay).sort(parPrix))[0], n = c && nomLangue(c), cm = !c && basSur(x);
    if (cm && !(o && o.prix <= cm)) return [eur(cm), 'Cardmarket'];
    if (!o) return ['—', lu.muet ? '' : tr('aucun prix sûr')];
    return [eur(o.prix), !n ? tr('langue à vérifier') : c === codeDe(lang) ? o.nom : F('en {0}', /^(fr|es|it)$/.test(UI) ? n.toLowerCase() : n)];
  }

  /* Le bloc : bloc(x) rend tout de suite la place des lignes, remplir(el, x, faire) y met les prix dès qu'eBay a répondu.
     faire(f) : laisse l'écran accompagner le changement de hauteur s'il y en a un.
     Sur la fiche d'un scellé (app.js, viewSealed), depart(x, langue) et bloc(x, langue, langues), puis fiche() une fois la page affichée. */
  // Ce qu'on peut montrer tout de suite dans cette langue ; rien tant que son eBay n'a pas été lu : fiche() le demande
  const pret = (x, l) => { const lu = dejaLu(x, true); return lu && !aLire(lu, l) ? lu : null; };
  /* Dans la recherche de scellés (25/12/2026, Jérémie : « mettre des annonces de vendeur bien référencé, surtout sur du chinois ») : une annonce
     par produit, chez un vendeur bien noté, au-dessus de la liste. Quatre produits au plus et un seul eBay, celui du lecteur : une
     recherche coûte quatre appels, contre cinq pour une seule fiche. La place est prise dès le départ, rien ne bouge ensuite. */
  const EN_TETE = 4, RANG_TYPE = ['Displays', 'ETB', 'Coffrets'];
  const rangType = x => { const k = RANG_TYPE.indexOf(x.catFr); return k < 0 ? 9 : k; };
  // Les boîtes d'abord, des plus récentes aux plus anciennes ; pas les cartons ni les lots, rarement vendus à l'unité
  const parmi = l => { const vu = new Set(), un = l.filter(x => { const k = x.asia ? origineScelle(x) : ''; return !vu.has(k) && vu.add(k); }).sort((a, b) => !!a.asia - !!b.asia); return [...un, ...l.filter(x => !un.includes(x))]; }; // une de chaque langue d'abord
  const aChercher = l => parmi(l.filter(x => !/\b(case|lot|\d+x|empty)\b/i.test(x.name) && coteDe(x)).sort((a, b) => rangType(a) - rangType(b) || (b.added || '').localeCompare(a.added || ''))).slice(0, EN_TETE);
  const cleVite = x => x.id + S.country + 'r';
  function luVite(x) { const v = LUES.get(cleVite(x)); return dejaLu(x, true) || dejaLu(x) || (v && Date.now() - v.le < 6e5 ? v.lu : null); }
  const enRoute = new Map(); // la page se redessine parfois pendant la lecture : la même demande n'est pas refaite
  function lireVite(x) {
    const lu = luVite(x), k = cleVite(x); if (lu) return Promise.resolve(lu);
    if (!enRoute.has(k)) enRoute.set(k, demanderVite(x).finally(() => enRoute.delete(k)));
    return enRoute.get(k);
  }
  async function demanderVite(x) {
    const E = await savoir(x), d = E.flou ? null : await lireEbay(x, E, false, marches().slice(0, 1)), lu = await relire(E, d, coteDe(x));
    if (d || E.flou) LUES.set(cleVite(x), { le: Date.now(), lu });
    return lu;
  }
  // La moins chère dans ma langue, sinon dans celle qu'on trouve. Un vendeur presque sans avis n'est jamais mis en avant ici
  function meilleure(x, lu) {
    const l = lu.offres.filter(o => confiance(o.av) < 3), c = langueTrouvee(x, l, codeDe(S.nameLang));
    const o = choisir(c ? l.filter(y => y.langue === c) : l, 1, c)[0]; return o && chezEbay(o); // port et douane compris
  }
  function vignette(x, lu) {
    const o = lu && meilleure(x, lu), pic = `<span class="thumb seal">${o && o.im ? `<img class="seal-photo" src="${esc(o.im)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : sealPic(x, 26)}</span><span class="oa-vn">${esc(nom(x))}</span>`;
    if (!lu) return `<a class="oa-v" href="#/scelle/${x.id}" data-pid="${x.id}" aria-busy="true">${pic}<b></b><span></span><span></span></a>`;
    if (!o) return `<a class="oa-v" href="#/scelle/${x.id}">${pic}<b class="oa-voir">${esc(tr('Voir les prix'))}</b><span>${esc(tr(lu.muet ? 'eBay ne répond pas' : 'pas d’annonce sûre'))}</span><span></span></a>`;
    return `<a class="oa-v" href="${esc(o.lien.url)}" target="_blank" rel="noopener${o.lien.partner ? ' sponsored' : ''}">${pic}<b><span class="num">${eur(o.prix)}</span> <small>${esc(port(o))}</small></b><span>${drapeau(o.lg, x) ? drapeau(o.lg, x) + ' ' + esc(o.note) : esc(maj([o.sous[0], o.note].filter(Boolean).join(' · ')))}</span><span>${esc(origine(o))}</span></a>`;
  }
  let attente = 0;

  /* La case « À partir de » change : son chiffre roule, son texte tourne (compter et tourner, carte-suivante.js). Un chiffre qui roule déjà
     va jusqu'au bout : même prix, on n'y touche pas ; autre prix, il repart de là où il s'est arrêté */
  const bas = d => [...d.querySelectorAll('.lab:not([aria-hidden])')].pop(), montant = v => (v.dataset.cpt != null ? v.dataset.cpt : v.textContent);
  function poser(d, html) {
    const C = window.CallItSuite, v = C && !calmMotion() && d.querySelector('.val'); if (!v || !/\d/.test(montant(v))) { d.outerHTML = html; return; }
    const m = document.createElement('div'); m.innerHTML = html; const n = m.firstElementChild, p = n.querySelector('.val'), l = bas(d), t = montant(v);
    if (p.textContent === t && bas(n).textContent === l.textContent && !d.hasAttribute('aria-busy')) return;
    if (v.dataset.cpt != null) { setTimeout(() => { if (d.isConnected) poser(d, html); }, 80); return; }
    const a = { e: l, t: l.textContent, w: l.offsetWidth }; d.replaceWith(n);
    if (/\d/.test(p.textContent) && p.textContent !== t) C.compter(p, t); if (bas(n).textContent !== a.t) C.tourner(bas(n), a, 1);
  }
  let haut = {}; // la hauteur du bloc quand on change de langue ({ id, h }) : sans les enchères il est plus court, et en bas de page les boutons fileraient sous le doigt
  window.CallItOuAcheter = {
    nom, vintage,
    annonces, // annonces(x) : les offres relues, pour la liste de cadeaux (liste.js)
    // La case à gauche de la cote : la moins chère en achat direct (le prix d'une enchère en cours ne dit rien). La toucher descend aux annonces
    departPese(x, l = pesesLus(x)) {
      const o = l && l.filter(y => y.eur).sort((a, b) => a.eur - b.eur)[0], sous = o ? 'eBay' : l && l.length ? tr('aux enchères') : l ? tr('aucun prix sûr') : '';
      return `<button type="button" class="oa-depart" data-act="versachat"${l ? '' : ' aria-busy="true"'}><span class="lab">${esc(tr('Pesé ou gradé'))}</span><span class="val num">${o ? F('dès {0}', eur(o.eur)) : l ? '—' : ''}</span><span class="lab">${esc(sous)}</span></button>`;
    },
    // Fiche d'un booster vintage, tout en bas de la page : rien ne bouge au-dessous quand les annonces arrivent
    peses(x) {
      const l = pesesLus(x);
      return `<div class="sect"><h2 class="h2 oa-titre">${esc(tr('Pesés ou gradés sur eBay'))}</h2></div><div class="pad"><section class="oa oa-fiche-pz" data-pz="${x.id}"${l ? '' : ' aria-busy="true"'}>${l ? corpsPeses(l) : `<div class="oa-ls">${vide(3)}</div>`}</section></div>`;
    },
    async remplirPeses() {
      const el = document.querySelector('[data-pz]'), x = el && SEALED && SEALED.byId.get(+el.dataset.pz); if (!x) return;
      if (el.hasAttribute('aria-busy')) { const l = await lirePeses(x).catch(e => { console.error(e); return null; }), z = document.querySelector(`[data-pz="${x.id}"][aria-busy]`); if (z) { z.innerHTML = corpsPeses(l); z.removeAttribute('aria-busy'); const c = document.querySelector('.oa-depart'); if (c) poser(c, this.departPese(x, l || [])); } }
      ebayCompte();
    },
    preparer: preparerTout, // à appeler à l'ouverture de l'écran, pour que la première fiche ne l'attende pas
    // Fiche d'un scellé : la case « À partir de », sous la photo. La toucher descend aux annonces
    // En attendant eBay (vite), le prix Cardmarket, déjà connu : le chiffre roule ensuite jusqu'au prix de l'annonce (Jérémie, 26/12/2026)
    depart(x, lang, lu = pret(x, lang), vite = false) {
      const [prix, ou] = !lu && vite && basSur(x) ? [eur(basSur(x)), 'Cardmarket'] : depart(x, lu, lang);
      return `<button type="button" class="oa-depart" data-act="versachat"${prix ? '' : ' aria-busy="true"'}><span class="lab">${esc(tr('À partir de'))}</span><span class="val num">${prix}</span><span class="lab">${esc(ou)}</span></button>`;
    },
    /* Produit sans photo au catalogue (boîtes chinoises à figurine, 26/12/2026) : celle de l'annonce, telle que le vendeur l'a mise, et qui ouvre
       cette annonce. Rien n'est copié ni gardé chez nous : l'annonce finie, une autre prend sa place. */
    photo(x, lang, lu = pret(x, lang)) {
      if (!lu) return ''; const c = langueTrouvee(x, lu.offres, codeDe(lang)), o = (c ? enLangueDe(lu.offres, c) : choisir(lu.offres, 3).map(chezEbay).sort(parPrix)).find(y => y.im);
      return o ? `<a class="oa-photo" href="${esc(o.lien.url)}" target="_blank" rel="noopener${o.lien.partner ? ' sponsored' : ''}"><img src="${esc(o.im.replace(/\/s-l\d+\./, '/s-l500.'))}" alt="${esc(nom(x))}" referrerpolicy="no-referrer"><span>${esc(tr('Photo de l’annonce eBay'))}</span></a>` : '';
    },
    // La même, en petit, dans la liste : la ligne ouvre la fiche, où se trouve l'annonce
    vignette(x, lu = luVite(x), taille = 225) {
      const o = lu && meilleure(x, lu); return o && o.im ? `<img class="seal-photo" src="${esc(o.im.replace(/\/s-l\d+\./, `/s-l${taille}.`))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
    },
    // Une autre langue : les prix et les annonces changent sur place, la page et sa courbe ne bougent pas
    langue(l) {
      const el = document.querySelector('.oa-fiche'), x = el && SEALED && SEALED.byId.get(+el.dataset.pid); if (!x) return false; const lu = pret(x, l);
      haut = { id: x.id, h: el.offsetHeight }; el.style.minHeight = haut.h + 'px';
      el.dataset.lang = l; el.querySelectorAll('.oa-lg').forEach(b => { b.classList.toggle('on', b.dataset.v === l); b.setAttribute('aria-pressed', b.dataset.v === l); });
      const a = document.querySelector('[data-act="sadd"]'); if (a) a.dataset.lang = l;
      const d = document.querySelector('.oa-depart'); if (d) d.outerHTML = this.depart(x, l);
      el.querySelector('.oa-lignes').innerHTML = lu ? surFiche(x, lu, l) : enAttente(x, l); this.fiche(); return true;
    },
    bloc(x, lang, langs) {
      const lu = dejaLu(x, !!lang);
      if (lang) return `<section class="oa oa-fiche" data-pid="${x.id}" data-lang="${lang}"${haut.id === x.id ? ` style="min-height:${haut.h}px"` : ''}><div class="oa-lgs" role="group" aria-label="${esc(tr('Langues'))}"${lu ? '' : ' aria-busy="true"'}>${ordre(lu, langs).map(l => `<button type="button" class="oa-lg${l === lang ? ' on' : ''}" data-act="slang" data-v="${l}" aria-pressed="${l === lang}"><span>${langFlag(l)}${esc(tr(LANG[l].name))}</span><b class="num">${prixLangue(lu, l)}</b></button>`).join('')}</div>
        <div class="oa-lignes">${pret(x, lang) ? surFiche(x, lu, lang) : enAttente(x, lang)}</div></section>`;
      return `<section class="oa"><h3>${esc(tr('Où l’acheter'))}</h3><div class="oa-ls"${lu ? '' : ' aria-busy="true"'}>${lu ? enBoutique(x, lu) : vide(x.added > '2015' ? PLACES() + 1 : 3)}</div>${ailleurs(x)}</section>`;
    },
    async remplir(el, x, faire) {
      const z = el.querySelector('.oa-ls[aria-busy]'); if (!z) return; const lu = await annonces(x); if (!el.isConnected) return;
      (faire || (f => f()))(() => { z.innerHTML = enBoutique(x, lu); z.removeAttribute('aria-busy'); });
    },
    // Au-dessus des résultats : la bande tout de suite, puis recherche() y met les annonces une fois la page affichée
    enRecherche(res) {
      const l = aChercher(res); if (!l.length) return '';
      return `<section class="oa-bande"><div class="pad between"><b>${esc(tr('Annonces eBay'))}</b>${ebayLink(ebayHome() + '/').partner ? `<span>${esc(tr('Liens partenaires'))}</span>` : ''}</div><div class="hrow">${l.map(x => vignette(x, luVite(x))).join('')}</div></section>`;
    },
    // Une demi-seconde sans rien taper avant de demander à eBay : chaque lettre serait une recherche
    recherche() {
      clearTimeout(attente); if (!document.querySelector('.oa-v[aria-busy]') && !document.querySelector('.fig-im[aria-busy]')) return;
      attente = setTimeout(async () => {
        const l = [...document.querySelectorAll('.oa-v[aria-busy]'), ...document.querySelectorAll('.fig-im[aria-busy]')].map(el => SEALED.byId.get(+(el.dataset.pid || el.dataset.an))).filter(Boolean);
        await preparerTout();
        await Promise.all(l.map(async x => {
          const lu = await lireVite(x).catch(e => { console.error(e); return { offres: [], muet: true }; });
          const el = document.querySelector(`.oa-v[aria-busy][data-pid="${x.id}"]`); if (el) el.outerHTML = vignette(x, lu); // la page a pu être redessinée entre-temps
          const g = document.querySelector(`.fig-im[data-an="${x.id}"]`), gi = g && this.vignette(x, lu, 500); if (g) g.removeAttribute('aria-busy'); if (gi) g.innerHTML = gi; // rubrique Figurines
          const r = document.querySelector(`.line [data-an="${x.id}"]`), im = r && this.vignette(x, lu); if (im) r.innerHTML = im;
        }));
      }, 600);
    },
    async fiche() {
      const el = document.querySelector('.oa-fiche'), x = el && SEALED && SEALED.byId.get(+el.dataset.pid); if (!x) return;
      const z = el.querySelector('.oa-lgs'), on = z.querySelector('.on'); if (on && on.offsetLeft + on.offsetWidth > z.scrollLeft + z.clientWidth) z.scrollLeft = on.offsetLeft - 16; // page redessinée : la langue choisie reste visible
      if (el.querySelector('[aria-busy]')) {
        const lu = await annonces(x, true); let lang; do { lang = el.dataset.lang; await completer(x, lu, lang); } while (lang !== el.dataset.lang); // une autre langue touchée entre-temps
        if (!el.isConnected) return; const d = document.querySelector('.oa-depart'), cases = Object.fromEntries([...z.children].map(b => [b.dataset.v, b])), langs = Object.keys(cases);
        el.querySelector('.oa-lignes').innerHTML = surFiche(x, lu, lang); if (d) poser(d, this.depart(x, lang, lu));
        const h = document.querySelector('.seal-hero.an'), ph = h && !h.querySelector('.oa-photo') && this.photo(x, lang, lu); if (ph) (h.querySelector('.seal-rg:not([data-s])') || h).innerHTML = ph; // au centre du rang (scelle-suivant.js)
        for (const l of langs) cases[l].lastChild.textContent = prixLangue(lu, l);
        if (z.hasAttribute('aria-busy')) { z.removeAttribute('aria-busy'); const range = ordre(lu, langs); if (range.join() !== langs.join()) z.append(...range.map(l => cases[l])); } // rangées une seule fois : rien ne bouge sous le doigt
      }
      ebayCompte();
    },
  };
  // Une fiche déjà ouverte quand ce fichier arrive (appli : les fichiers se chargent l'un après l'autre)
  if (DB && S.face && (parseHash().parts[0] === 'scelle' || document.querySelector('.srch-sc'))) render(true);
})(globalThis);
