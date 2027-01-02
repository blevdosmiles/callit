/* CallIt! · Quiz sur les cartes (idée du 06/12/2026 : « des questions sur des cartes des sets, répondre le plus
   vite possible et correctement »). Écran #/quiz.
   - « Défi du jour » : 10 cartes, sans limite de temps (06/12 : « trop de stress »), les mêmes pour tout le monde ce jour-là (jour UTC, tirage
     calculé à partir de la date et du jeu). Une partie par jour et par jeu, classement du jour (table quiz_scores,
     outils/supabase/quiz.sql), score à partager sans dévoiler les réponses.
   - « M'entraîner » : autant de parties qu'on veut, hors classement, sur un thème et sur toutes les cartes ou sa collection.
   Questions (avis du 06/12) : set, illustrateur, cote (laquelle vaut le plus), année de sortie, caméo (Pokémon),
   numéro dans le set (points doublés, question difficile). Pas de rareté ni de nom dans une autre langue.
   Tout vient de la base de l'appli : rien n'est inventé. Le classement du quiz est à part du rang de grader.
   Score : 100 points par bonne réponse, 200 pour le numéro ; à égalité, le plus rapide passe devant au classement.
   On touche une réponse pour la choisir, puis « Valider » (un seul toucher validait sans le vouloir).
   Réutilise les fonctions de app/ (CARDS, DB, BYKEY, price, cimg, cardName, setName…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const N_Q = 10, MAX_MS = 600000;
  const jourUTC = () => new Date().toISOString().slice(0, 10);

  // ---------- Hasard reproductible ----------
  // FNV-1a : le même texte donne toujours le même nombre (tirage du défi identique sur tous les appareils)
  function h32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function rng(seed) { let a = h32(String(seed)) || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
  const melange = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // Les k cartes de la liste au plus petit « hash(graine + clé) » : ajouter des cartes à la base ne change presque pas le tirage
  const plusPetits = (list, seed, k, key = c => c.key) => list.map(c => [h32(seed + '|' + key(c)), c]).sort((a, b) => a[0] - b[0]).slice(0, k).map(x => x[1]);

  // ---------- Cartes possibles ----------
  const RARES_NON = new Set(['Common', 'Uncommon', 'None', 'Promo', 'Classic Collection']);
  let POOL = null; // { db, cartes, parSet: Map(si → cartes), ills: Map(si → Set(i)) }
  function setOk(st) { return st && !st.x && (!PKM || (st.reg === 'en' && !/promo/i.test(st.name.en || '') && st.serie !== 'misc' && st.serie !== 'tcgp')); }
  function pool() {
    if (POOL && POOL.db === DB) return POOL;
    const cartes = [], parSet = new Map(), ills = new Map();
    for (const c of CARDS) {
      if (c.x || !setOk(c.set)) continue;
      if (PKM ? RARES_NON.has(DB.rars[c.r]) : !c.im) continue;
      cartes.push(c);
      (parSet.get(c.s) || parSet.set(c.s, []).get(c.s)).push(c);
      if (c.i != null && DB.ills[c.i]) (ills.get(c.s) || ills.set(c.s, new Set()).get(c.s)).add(c.i);
    }
    return (POOL = { db: DB, cartes, parSet, ills });
  }
  const annee = c => (c.set.date || '').slice(0, 4);
  const numTxt = c => (totN(c) && /^\d+$/.test(c.numN || '') ? c.num + '/' + c.set.count : c.num);
  const ill = c => (c.i != null ? DB.ills[c.i] || '' : '');

  // ---------- Questions ----------
  // Chaque question : { t, cartes, txt, opts: [{ l, ok }], cache (bas de la carte caché), x (multiplicateur), info }
  const infoCarte = c => {
    const bits = [cardName(c), numTxt(c), setName(c.set) + (annee(c) ? ' (' + annee(c) + ')' : '')].filter(Boolean).join(', ') + '.';
    return ill(c) ? bits + ' ' + F('Illustrée par {0}.', ill(c)) : bits;
  };
  function choix(bonne, autres, r) { return melange([{ l: bonne, ok: true }, ...autres.slice(0, 3).map(l => ({ l, ok: false }))], r); }

  // Anecdotes Pokémon (jeux, dessin animé, histoire des cartes), écrites à la main et vérifiées, chacune avec sa source.
  // [question, [bonne réponse, 3 fausses], explication, lien de la source, nom de la source]. Demande du 12/12/2026.
  const ANEC = [["Les premiers jeux Pokémon sont sortis au Japon en…", ["1996", "1994", "1998", "1999"], "Pokémon Rouge et Vert sont sortis le 27 février 1996 sur Game Boy. Ce jour est devenu le Pokémon Day.", "https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_Red_and_Green_Versions", "Bulbapedia"], ["D'après Ken Sugimori, le tout premier Pokémon dessiné est…", ["Rhinoféros", "Pikachu", "Bulbizarre", "Mew"], "Rhinoféros est reconnu par le Guinness des records comme le premier Pokémon créé.", "https://www.guinnessworldrecords.com/world-records/118127-first-pokemon-character", "Guinness World Records"], ["Les toutes premières cartes Pokémon sont sorties au Japon en…", ["Octobre 1996", "Février 1996", "Avril 1997", "Janvier 1999"], "Le premier set japonais est sorti le 20 octobre 1996. Les cartes en anglais n'arrivent que le 9 janvier 1999.", "https://en.wikipedia.org/wiki/Base_Set_(Pok%C3%A9mon)", "Wikipédia"], ["Jusqu'en 2003, les cartes Pokémon en anglais étaient publiées par…", ["Wizards of the Coast", "Nintendo", "Bandai", "Konami"], "Wizards of the Coast, l'éditeur de Magic, a publié les cartes Pokémon en anglais de 1999 à 2003.", "https://bulbapedia.bulbagarden.net/wiki/Skyridge_(TCG)", "Bulbapedia"], ["Le dernier set publié par Wizards of the Coast, c'est…", ["Skyridge", "Aquapolis", "Expedition", "Neo Destiny"], "Skyridge est sorti en mai 2003, juste avant la fin du contrat de Wizards. Il n'a été imprimé qu'une fois, d'où ses prix élevés.", "https://bulbapedia.bulbagarden.net/wiki/Skyridge_(TCG)", "Bulbapedia"], ["Une carte « Shadowless » du Set de base, ça veut dire…", ["Le cadre de l'illustration n'a pas d'ombre", "La carte n'a pas de symbole de rareté", "Le Pokémon n'a pas d'ombre au sol", "La carte est imprimée sans holo"], "Sur les premiers tirages anglais, le cadre de l'illustration n'a pas d'ombre à droite. Ces cartes sont plus rares que les Illimitées.", "https://bulbapedia.bulbagarden.net/wiki/1st_Edition_(TCG)", "Bulbapedia"], ["Le symbole « Édition 1 » sur une carte veut dire…", ["Elle vient du premier tirage du set", "C'est la première carte du set", "Elle a été gagnée en tournoi", "C'est une carte de démonstration"], "Les cartes Édition 1 viennent du premier tirage d'un set, avant les tirages Illimités.", "https://bulbapedia.bulbagarden.net/wiki/1st_Edition_(TCG)", "Bulbapedia"], ["La carte Pikachu Illustrator s'obtenait…", ["En gagnant un concours de dessin", "Dans un booster", "Avec un billet de cinéma", "Avec un jeu Game Boy"], "Elle récompensait un concours d'illustration du magazine CoroCoro en 1998. Elle n'a jamais été vendue en booster.", "https://www.guinnessworldrecords.com/news/2026/2/logan-pauls-rare-pokemon-card-becomes-most-expensive-ever-sold-in-record-setting-auction", "Guinness World Records"], ["En février 2026, une Pikachu Illustrator PSA 10 est devenue la carte la plus chère du monde. Elle s'est vendue…", ["Environ 16,5 millions $", "Environ 5 millions $", "Environ 900 000 $", "Environ 50 millions $"], "L'exemplaire PSA 10 de Logan Paul s'est vendu 16 492 000 $, un record mondial.", "https://www.guinnessworldrecords.com/news/2026/2/logan-pauls-rare-pokemon-card-becomes-most-expensive-ever-sold-in-record-setting-auction", "Guinness World Records"], ["Aux États-Unis, la carte Mew Antique était offerte avec…", ["Un billet pour le film Pokémon 2000", "Le jeu Pokémon Jaune", "Un menu de fast-food", "Un abonnement à un magazine"], "Elle était donnée avec un billet pour le film Pokémon 2000, seulement la première semaine.", "https://animenewsnetwork.com/news/2000-06-21/pokemon-the-movie-2000-cards", "Anime News Network"], ["Imakuni?, qu'on voit sur plusieurs cartes, c'est en vrai…", ["Un vrai membre de l'équipe qui crée les cartes", "Un personnage du dessin animé", "Le créateur de Pokémon", "Un champion du monde"], "C'est Tomoaki Imakuni, membre de Creatures, la société qui crée les cartes. Il chante aussi et a dessiné des cartes.", "https://bulbapedia.bulbagarden.net/wiki/Tomoaki_Imakuni", "Bulbapedia"], ["Le créateur de Pokémon s'appelle…", ["Satoshi Tajiri", "Shigeru Miyamoto", "Ken Sugimori", "Hideo Kojima"], "Satoshi Tajiri a fondé Game Freak, le studio qui a créé les jeux Pokémon.", "https://en.wikipedia.org/wiki/Satoshi_Tajiri", "Wikipédia"], ["Pokémon vient d'une passion d'enfance de Satoshi Tajiri. Laquelle ?", ["Attraper des insectes", "La pêche", "Les cartes à jouer", "Les dinosaures"], "Enfant, il collectionnait les insectes : ses camarades le surnommaient « Dr Insecte ».", "https://en.wikipedia.org/wiki/Satoshi_Tajiri", "Wikipédia"], ["En japonais, Sacha s'appelle Satoshi, comme le créateur de Pokémon. Son rival Régis, lui, s'appelle…", ["Shigeru, comme Shigeru Miyamoto", "Hideo", "Takeshi", "Kenji"], "Le rival porte le prénom de Shigeru Miyamoto, le créateur de Mario, que Tajiri voyait comme un mentor.", "https://en.wikipedia.org/wiki/Ash_Ketchum", "Wikipédia"], ["Le premier épisode du dessin animé Pokémon est passé au Japon en…", ["Avril 1997", "Février 1996", "Décembre 1998", "Janvier 1999"], "Le premier épisode, « Pikachu, je te choisis ! », est passé le 1er avril 1997 sur TV Tokyo.", "https://en.wikipedia.org/wiki/Pok%C3%A9mon,_I_Choose_You!", "Wikipédia"], ["L'épisode « Dennō Senshi Porygon » n'a plus jamais été diffusé. Pourquoi ?", ["Ses flashs ont fait faire des malaises à des centaines d'enfants", "Il dévoilait un Pokémon secret", "Il était jugé trop violent", "Sa bande-son a été perdue"], "Diffusé une seule fois le 16 décembre 1997, il a envoyé plus de 600 enfants à l'hôpital. Le dessin animé s'est arrêté quatre mois.", "https://en.wikipedia.org/wiki/Denn%C5%8D_Senshi_Porygon", "Wikipédia"], ["Mew est dans les premiers jeux Pokémon parce que…", ["Un programmeur l'a ajouté en secret à la fin", "Il était prévu dès le début", "Nintendo l'a demandé", "Il est arrivé par une mise à jour"], "Shigeki Morimoto l'a glissé dans la place libérée à la fin du développement, sans que Nintendo le sache.", "https://www.gamespot.com/articles/how-mew-saved-pokemon/1100-6490812/", "GameSpot"], ["D'où vient le « Pika » de Pikachu ?", ["Le bruit d'une étincelle en japonais", "Un petit animal, le pika", "Le nom de sa créatrice", "Un éternuement"], "« Pika » évoque un éclair ou une étincelle. Sa créatrice Atsuko Nishida dit que la ressemblance avec l'animal pika est un hasard.", "https://soranews24.com/2018/05/03/shocking-news-star-pokemon-pikachus-design-isnt-based-on-a-mouse/", "SoraNews24"], ["Pikachu a été dessiné pour la première fois par…", ["Atsuko Nishida", "Ken Sugimori", "Satoshi Tajiri", "Mitsuhiro Arita"], "Atsuko Nishida, de Game Freak, a dessiné Pikachu. Elle ne voulait pas en faire une souris au départ.", "https://soranews24.com/2018/05/03/shocking-news-star-pokemon-pikachus-design-isnt-based-on-a-mouse/", "SoraNews24"], ["Le Set de base anglais de 1999 compte combien de cartes ?", ["102", "151", "64", "130"], "102 cartes : 69 Pokémon, 26 Dresseurs et 7 Énergies.", "https://en.wikipedia.org/wiki/Base_Set_(Pok%C3%A9mon)", "Wikipédia"], ["Pokémon GO est sorti en…", ["2016", "2014", "2018", "2012"], "Sorti en juillet 2016, c'est l'appli la plus téléchargée sur iPhone en une première semaine.", "https://www.guinnessworldrecords.com/world-records/437197-most-downloaded-iphone-app-in-its-first-week", "Guinness World Records"], ["D'après la plupart des estimations, la franchise qui a rapporté le plus d'argent au monde, c'est…", ["Pokémon", "Star Wars", "Mickey Mouse", "Hello Kitty"], "Pokémon est en tête de la plupart des classements, surtout grâce aux produits dérivés, même si les chiffres varient selon les sources.", "https://www.gamesradar.com/games/pokemon/pokemons-myth-like-status-as-the-worlds-highest-grossing-media-franchise-thrown-into-question-as-wiki-editor-says-it-may-have-been-surpassed-and-we-just-dont-know-it", "GamesRadar+"]];
  // Dessins lus avec surSite() : reactions-quiz/ n'est pas livré dans l'appli téléphone, ils y étaient cassés (24/12/2026)
  // Image des anecdotes (15/12/2026 : « le mieux c'est de varier ») : ses 4 choix + 6 dessins faits pour (dont la main sur l'épaule), à tour de rôle
  const ANEC_IMG = ['chat-monocle', 'carlin-livre', 'hibou-savant', 'singe-detective', 'raton-prof', 'chat-calcule', 'shiba-epaule', 'pingouin-loupe', 'hamster-historien', 'hibou-epaule'], anecImg = i => ANEC_IMG[(i || 0) % ANEC_IMG.length];
  // dans une partie, les anecdotes qui se suivent changent d'image
  const anecImgQ = () => { const premiere = P.qs.find(x => x.t === 'anec'); return anecImg((premiere ? premiere.a : 0) + P.qs.slice(0, P.i).filter(x => x.t === 'anec').length); };
  function qAnec(i, r) {
    const a = ANEC[i]; if (!a) return null;
    return { t: 'anec', a: i, cartes: [], txt: F(a[0]), opts: choix(F(a[1][0]), a[1].slice(1).map(x => F(x)), r), x: 1 };
  }
  function qSet(c, r) {
    const P = pool(), bon = setName(c.set), vus = new Set([bon]);
    const proches = DB.sets.map((st, si) => ({ st, si })).filter(x => P.parSet.has(x.si) && x.st !== c.set)
      .sort((a, b) => Math.abs(Date.parse(a.st.date) - Date.parse(c.set.date)) - Math.abs(Date.parse(b.st.date) - Date.parse(c.set.date))).slice(0, 8);
    const autres = [];
    for (const x of melange(proches, r)) { const n = setName(x.st); if (!vus.has(n)) { vus.add(n); autres.push(n); } if (autres.length === 3) break; }
    if (autres.length < 3) return null;
    return { t: 'set', cartes: [c], txt: F('De quel set vient cette carte ?'), opts: choix(bon, autres, r), cache: true, x: 1, info: infoCarte(c) };
  }
  // 15/12/2026 (capture Scarabrute) : sur les cartes Pokémon de l'époque EX (2003 à mi-2007, Japon compris), le nom de
  // l'illustrateur est écrit juste sous l'image et pas en bas de la carte : la bande ne le cache pas, ces cartes sont écartées
  const illSousImage = c => { if (!PKM || !c.set) return false; const d = Date.parse(c.set.date); return d >= Date.UTC(2002, 10, 1) && d < Date.UTC(2007, 6, 1); };
  function qIll(c, r) {
    const bon = ill(c); if (!bon || illSousImage(c)) return null;
    const P = pool(), vus = new Set([bon]), autres = [];
    const dans = [...(P.ills.get(c.s) || [])].map(i => DB.ills[i]);
    const ailleurs = DB.sets.map((st, si) => si).filter(si => P.ills.has(si)).sort((a, b) => Math.abs(Date.parse(DB.sets[a].date) - Date.parse(c.set.date)) - Math.abs(Date.parse(DB.sets[b].date) - Date.parse(c.set.date))).slice(0, 6)
      .flatMap(si => [...P.ills.get(si)].map(i => DB.ills[i]));
    for (const n of [...melange(dans, r), ...melange(ailleurs, r)]) { if (n && !vus.has(n) && !/^(n\/a|unknown)$/i.test(n)) { vus.add(n); autres.push(n); } if (autres.length === 3) break; }
    if (autres.length < 3) return null;
    return { t: 'ill', cartes: [c], txt: F('Qui a illustré cette carte ?'), opts: choix(bon, autres, r), cache: true, x: 1, info: infoCarte(c) };
  }
  function qAnnee(c, r) {
    const y = +annee(c); if (!y) return null;
    const max = new Date().getUTCFullYear(), cand = [];
    for (let d = 1; d <= 5; d++) { if (y - d >= 1996) cand.push(y - d); if (y + d <= max) cand.push(y + d); }
    const autres = melange(cand.slice(0, 6), r).map(String);
    return { t: 'annee', cartes: [c], txt: F('En quelle année est sortie cette carte ?'), opts: choix(String(y), autres, r).sort((a, b) => a.l - b.l), cache: true, x: 1, info: infoCarte(c) };
  }
  function qNum(c, r) {
    const L = (pool().parSet.get(c.s) || []).concat(CARDS.filter(x => x.s === c.s && !x.x)).filter((x, i, a) => a.indexOf(x) === i && x.num !== c.num);
    if (L.length < 3) return null;
    const n = parseInt(c.num, 10);
    const proches = L.map(x => ({ x, d: isNaN(n) ? 0 : Math.abs(parseInt(x.num, 10) - n) })).filter(o => !isNaN(o.d)).sort((a, b) => a.d - b.d).slice(0, 8).map(o => numTxt(o.x));
    const autres = [...new Set(melange(proches, r))].filter(v => v !== numTxt(c));
    if (autres.length < 3) return null;
    return { t: 'num', cartes: [c], txt: F('Quel est le numéro de cette carte ?'), opts: choix(numTxt(c), autres, r), cache: true, x: 2, info: infoCarte(c) };
  }
  // Promos : à quelle occasion la carte a été distribuée (idée du 13/12/2026, « genre Psyduck Munch »).
  // L'occasion vient de la base (champ ev, 2 483 promos Pokémon) ; les 3 autres choix sont pris parmi les occasions de la
  // même époque (± 4 ans), sans deux noms de la même famille (« Meiji Chocolate, June 2005 » / « … June 2004 »).
  const TEINTES = new Map(); // clé de carte → promesse des 3 teintes de sa nébuleuse dans le quiz
  let QH = null; // teintes affichées en ce moment (le fondu part d'elles)
  function teintesDe(c) {
    if (TEINTES.has(c.key)) return TEINTES.get(c.key);
    const m = /src="([^"]+)"/.exec(cimg(c, { big: true }));
    const p = m && window.CallItAttente && CallItAttente.palette
      ? CallItAttente.palette(SHARE_API + '/api/image?u=' + encodeURIComponent(m[1].replace(/&amp;/g, '&'))).then(l => (l && l.length ? l.slice(0, 3).map(o => o.h) : null)).catch(() => null)
      : Promise.resolve(null);
    TEINTES.set(c.key, p); return p;
  }
  // Pose les teintes ; pour un fondu, chaque teinte prend le plus court chemin sur le cercle des couleurs (350° → 10°, pas 350° → 10° à l'envers)
  function poseTeintes(el, h, fondu) {
    if (!h) return;
    const v = h.map((x, k) => { if (!fondu || !QH) return x; let d = ((x - QH[k]) % 360 + 540) % 360 - 180; return QH[k] + d; });
    if (fondu) { QH = v; void getComputedStyle(el).backgroundImage; } // lu avant le changement : le navigateur part bien des anciennes couleurs
    v.forEach((x, k) => el.style.setProperty('--qh' + (k + 1), x));
  }
  let PROMOS = null;
  const anEv = e => { const m = /\b(19[89]\d|20[0-3]\d)\b/.exec(e); return m ? +m[1] : 0; };
  function promos() {
    if (PROMOS && PROMOS.db === DB) return PROMOS;
    const L = CARDS.filter(c => c.ev && !c.x && c.set && typeof imgOrder === 'function' && imgOrder(c, 'fr').length);
    // Année de chaque occasion : celle écrite dans son nom, sinon l'année du set de ses cartes
    const ans = new Map();
    for (const c of CARDS) if (c.ev && !ans.get(c.ev)) ans.set(c.ev, anEv(c.ev) || +String((c.set && c.set.date) || '').slice(0, 4) || 0);
    return (PROMOS = { db: DB, L, ans });
  }
  const famille = e => e.toLowerCase().replace(/\b(19|20)\d\d\b/g, '').split(/[ ,]+/).filter(Boolean).slice(0, 2).join(' ');
  function qPromo(c, r) {
    const P = promos(), an = P.ans.get(c.ev) || 0;
    // Une fois sur trois, quand le nom de l'occasion donne l'année : « En quelle année… » (« parfois le lieu, parfois l'année »)
    if (anEv(c.ev) && r() < 0.34) {
      const a = anEv(c.ev), autres = melange([-3, -2, -1, 1, 2, 3].map(x => a + x).filter(x => x >= 1996 && x <= new Date().getFullYear()), r).slice(0, 3).map(String);
      if (autres.length === 3) return { t: 'promo', cartes: [c], txt: F('En quelle année cette carte a-t-elle été distribuée ?'), opts: choix(String(a), autres, r), cache: true, x: 1, info: infoCarte(c) + ' ' + c.ev + '.' };
    }
    if (!an) return null;
    const vus = new Set([famille(c.ev)]), autres = [];
    const proches = [...P.ans].filter(([e, d]) => e !== c.ev && d && Math.abs(d - an) <= 3);
    for (const [e] of melange(proches, r)) { const f = famille(e); if (!vus.has(f)) { vus.add(f); autres.push(e); } if (autres.length === 3) break; }
    if (autres.length < 3) return null;
    return { t: 'promo', cartes: [c], txt: F('À quelle occasion cette carte a-t-elle été distribuée ?'), opts: choix(c.ev, autres, r), x: 1, info: infoCarte(c) };
  }
  function qCote(a, b) {
    const pa = price(a), pb = price(b);
    if (!(pa >= 2 && pb >= 2) || Math.max(pa, pb) / Math.min(pa, pb) < 1.5) return null;
    return { t: 'cote', cartes: [a, b], txt: F('Laquelle a la plus grosse cote ?'), opts: [{ l: cardName(a), ok: pa > pb, c: a }, { l: cardName(b), ok: pb > pa, c: b }], x: 1,
      info: F('{0} : {1}. {2} : {3}.', cardName(a) + ' (' + setName(a.set) + ')', eurC(pa), cardName(b) + ' (' + setName(b.set) + ')', eurC(pb)) };
  }
  // Caméos (Pokémon) : un Pokémon dessiné sur la carte sans en être le sujet (liste RotomAmiti, déjà dans la Recherche)
  let INV = null;
  // Plusieurs tournures (12/12/2026 : « fais des synonymes ») ; jamais « se cache » : la liste ne dit pas si le Pokémon est caché
  const QCAM = [['Quel autre Pokémon apparaît sur cette carte ?', 'Quel Pokémon s’est glissé sur cette carte ?', 'Qui d’autre fait une apparition sur cette carte ?'],
    ['Quels autres Pokémon apparaissent sur cette carte ?', 'Quels Pokémon se sont glissés sur cette carte ?', 'Qui d’autre fait une apparition sur cette carte ?']];
  // La table des espèces écrit parfois « Farfurex de Hisui V », « Terapagos-ex » : on garde le nom seul
  const sansForme = n => (n || '').replace(/[- ](ex|gx|v|vmax|vstar)$/i, '');
  function qCameo(key, r) {
    const c = BYKEY.get(key); if (!c || !CAMEOS) return null;
    if (!INV || INV.src !== CAMEOS) { INV = { src: CAMEOS, m: new Map() }; for (const [dex, ks] of Object.entries(CAMEOS.d)) for (const k of ks) if (!camEvident(BYKEY.get(k), dex)) (INV.m.get(k) || INV.m.set(k, new Set()).get(k)).add(+dex); }
    const dexs = [...(INV.m.get(key) || [])]; if (!dexs.length) return null;
    const bonDex = dexs[Math.floor(r() * dexs.length)], bon = sansForme(speciesName(bonDex)); if (!bon) return null;
    const exclus = new Set([...dexs, +c.dex]), autres = [], vus = new Set([bon]);
    const tous = Object.keys(DB.species).map(Number).filter(d => d > 0 && !exclus.has(d));
    for (const d of melange(tous, r)) { const n = sansForme(speciesName(d)); if (n && !vus.has(n)) { vus.add(n); autres.push(n); } if (autres.length === 3) break; }
    return { t: 'cameo', dex: bonDex, cartes: [c], txt: F(QCAM[dexs.length > 1 ? 1 : 0][Math.floor(r() * 3)]), opts: choix(bon, autres, r), x: 1,
      info: F('{0} apparaît sur {1}, {2}.', bon, cardName(c), setName(c.set)) };
  }

  // ---------- Tirage d'une partie ----------
  // One Piece, Yu-Gi-Oh!, Digimon et Gundam n'ont aucun illustrateur dans la base : les niveaux 3 et 4 en demandaient, « Pas assez de
  // cartes pour ce niveau » s'affichait à chaque essai et les niveaux 4 et 5 restaient fermés pour toujours (24/12/2026)
  const avecIll = () => !!(DB.ills && DB.ills.length);
  const THEMES = () => [['tout', 'Tout'], ['set', 'Sets'], ...(avecIll() ? [['ill', 'Illustrateurs']] : []), ['cote', 'Cotes'], ['annee', 'Années'], ...(PKM ? [['cameo', 'Caméos'], ['promo', 'Promos'], ['anec', 'Anecdotes']] : []), ['num', 'Numéros']];
  function plan(theme, unSet) {
    const p = planTypes(theme, unSet); if (avecIll()) return p;
    const autres = theme === 'niv3' ? ['cote'] : unSet ? ['num', 'cote'] : ['annee', 'num', 'cote']; let k = 0;
    return p.map(t => (t === 'ill' ? autres[k++ % autres.length] : t));
  }
  function planTypes(theme, unSet) {
    // Un seul set choisi : « de quel set » et « quelle année » n'ont plus de sens
    if (unSet && (theme === 'tout' || theme === 'set' || theme === 'annee')) return PKM ? ['ill', 'ill', 'ill', 'cote', 'cote', 'cote', 'cameo', 'num', 'num', 'anec'] : ['ill', 'ill', 'ill', 'ill', 'cote', 'cote', 'cote', 'cote', 'num', 'num'];
    // Niveaux de connaissance : un thème par niveau (caméos et anecdotes glissés pour Pokémon)
    if (theme === 'niv1') return ['annee', 'annee', 'annee', 'annee', 'annee', 'cote', 'cote', 'cote', 'cote', 'cote'];
    if (theme === 'niv2') return PKM ? ['set', 'set', 'set', 'set', 'set', 'set', 'set', 'set', 'cameo', 'anec'] : Array(N_Q).fill('set');
    if (theme === 'niv3') return PKM ? ['ill', 'ill', 'ill', 'ill', 'ill', 'ill', 'ill', 'ill', 'cameo', 'anec'] : Array(N_Q).fill('ill');
    if (theme === 'niv4') return PKM ? ['set', 'set', 'set', 'ill', 'ill', 'ill', 'annee', 'promo', 'cote', 'cote'] : ['set', 'set', 'set', 'ill', 'ill', 'ill', 'annee', 'annee', 'cote', 'cote'];
    if (theme === 'niv5') return Array(N_Q).fill('num');
    if (theme !== 'tout') return Array(N_Q).fill(theme);
    return PKM ? ['set', 'set', 'ill', 'ill', 'cote', 'cote', 'annee', 'cameo', 'num', 'anec'] : ['set', 'set', 'set', 'ill', 'ill', 'cote', 'cote', 'cote', 'annee', 'num'];
  }
  // Cartes dont le dessin se montre seul, en grand, sur l'accueil. Pas les ex, GX, V, VMAX : « Talent » ou la règle des Téracristal passerait dessus
  const nette = c => hasImg(c) && (!PKM || (c.dex && !/[- ](GX|EX|ex|V|VMAX|VSTAR|BREAK|LEGEND)$/.test(cardName(c, 'en')) && (AR_SIR.has(rar(c)) || !FULLART.has(rar(c)))));
  function tirer(seed, theme, cartes, unSet) {
    const r = rng(seed + '|ordre'), types = melange(plan(theme, unSet), r), out = [], pris = new Set();
    // Défi du jour (26/12/2026) : la première question est toujours « Laquelle a la plus grosse cote ? », c'est elle que l'accueil pose
    if (seed.startsWith('defi|')) { const i = types.indexOf('cote'); if (i > 0) types.unshift(...types.splice(i, 1)); }
    const duel = seed.startsWith('defi|') ? plusPetits(pool().cartes.filter(c => price(c) >= 2 && nette(c)), seed + '|duel', 60) : []; // et ses deux dessins y sont en grand (02/01/2027)
    const L = cartes || pool().cartes;
    const ordre = plusPetits(L, seed, Math.min(L.length, 400));
    let at = 0;
    const suivante = () => { while (at < ordre.length) { const c = ordre[at++]; if (!pris.has(c.key)) return c; } return null; };
    // Cartes avec une cote pour la question « laquelle vaut le plus » (tirées à part : beaucoup de cartes valent moins de 2 €)
    const cheres = plusPetits(L.filter(c => price(c) >= 2), seed + '|cote', 120);
    const chere = () => { while (cheres.length) { const c = cheres.shift(); if (!pris.has(c.key)) return c; } return null; };
    const anecs = PKM ? melange(ANEC.map((_, i) => i), rng(seed + '|anec')) : [];
    const promosT = PKM && types.includes('promo') ? plusPetits(cartes ? (k => promos().L.filter(c => k.has(c.key)))(new Set(cartes.map(c => c.key))) : promos().L, seed + '|promo', 40) : [];
    const camKeys = PKM && CAMEOS ? plusPetits([...new Set(Object.entries(CAMEOS.d).flatMap(([dex, ks]) => ks.filter(k => !camEvident(BYKEY.get(k), dex))))].filter(k => { const c = BYKEY.get(k); return c && (!cartes || cartes.includes(c)); }), seed + '|cam', 40, k => k) : [];
    for (const t of types) {
      let q = null, essais = 0;
      while (!q && essais++ < 30) {
        if (t === 'cameo') { const k = camKeys.shift(); if (!k) break; if (!pris.has(k)) q = qCameo(k, rng(seed + '|' + k)); continue; }
        if (t === 'cote' && !out.length && duel.length > 1) { const a = duel.shift(), b = duel.shift(); if (cardName(a) !== cardName(b)) q = qCote(a, b); continue; }
        if (t === 'cote') { const a = chere(), b = chere(); if (!a || !b) break; q = qCote(a, b); continue; }
        if (t === 'promo') { const c = promosT.shift(); if (!c) break; if (!pris.has(c.key)) q = qPromo(c, rng(seed + '|promo|' + c.key)); continue; }
        if (t === 'anec') { if (!anecs.length) break; const i = anecs.shift(); q = qAnec(i, rng(seed + '|anec|' + i)); continue; }
        const c = suivante(); if (!c) break;
        const rq = rng(seed + '|' + t + '|' + c.key);
        q = t === 'set' ? qSet(c, rq) : t === 'ill' ? qIll(c, rq) : t === 'annee' ? qAnnee(c, rq) : qNum(c, rq);
      }
      if (q) { q.cartes.forEach(c => pris.add(c.key)); out.push(q); }
    }
    return out;
  }

  // ---------- Partie en cours ----------
  let P = null; // { mode: 'defi'|'entrainement', jeu, qs, i, rep: [{ ok, ms, pts }], t0, fini, choisi }
    const defis = () => load('quizDefi', {});
  const defiDuJour = () => { const d = defis()[GAME]; return d && d.jour === jourUTC() ? d : null; };
  let reglages = load('quizEntrainement', { theme: 'tout', cartes: 'toutes' });

  // Sets proposés pour s'entraîner sur un seul set : ceux qui ont assez de cartes, du plus récent au plus ancien
  function setsQuiz() {
    const P = pool();
    return [...P.parSet.entries()].filter(([, l]) => l.length >= 12).map(([si]) => si)
      .sort((a, b) => (Date.parse(DB.sets[b].date) || 0) - (Date.parse(DB.sets[a].date) || 0));
  }
  function setChoisi() {
    const L = setsQuiz(), id = reglages.set;
    const si = L.find(i => DB.sets[i].id === id);
    return si != null ? si : (L.length ? L[0] : -1);
  }
  /* Quiz sur un Pokémon, un illustrateur ou une série (demande du 26/12/2026 : « des quiz sur certains Pokémon ou illustrateurs »),
     lancé depuis l'accueil : 5 questions, hors classement. On ne demande jamais ce que le sujet dit déjà (l'illustrateur dans un quiz
     sur un illustrateur) ; la cote, l'année, le set et l'illustrateur viennent de la base, comme les autres questions. */
  /* Trois niveaux par sujet (02/01/2027 : « j'ai fait le test sur Mew mais après il reste ») : 4 bonnes sur 5 ouvrent le suivant, puis
     l'accueil passe à un illustrateur, puis à un set, puis à un autre Pokémon. 1 : cotes et années ; 2 : sets et illustrateurs ; 3 : surtout les numéros. Les cartes déjà
     posées ne reviennent pas tant qu'il en reste assez. Gardé sur l'appareil, et dans le compte (cloudflare/points.js, /api/quiz/sujets). */
  const SUJET = {
    dex: [['annee', 'cote', 'annee', 'cote', 'cote'], ['ill', 'set', 'ill', 'set', 'set'], ['num', 'ill', 'num', 'set', 'num']],
    ill: [['annee', 'cote', 'annee', 'cote', 'cote'], ['annee', 'set', 'cote', 'set', 'set'], ['num', 'set', 'num', 'set', 'num']],
    set: [['ill', 'cote', 'cote', 'cote', 'cote'], ['ill', 'ill', 'cote', 'ill', 'ill'], ['num', 'ill', 'num', 'num', 'num']]
  };
  const NIV_S = 3, SVUS = new Map(); // sujet → clés des cartes déjà posées depuis l'ouverture
  // Le nom de l'illustrateur et non son rang dans la base, qui change avec les ajouts
  const cleSujet = (type, id) => type + ':' + (type === 'ill' ? DB.ills[+id] : id);
  const sujets = () => load('quizSujets', {})[GAME] || {}; // { 'dex:151': [niveaux réussis, date] }
  let sujetsSync = '';
  function synchroSujets(force) {
    if (!me || (!force && sujetsSync === GAME + me.id)) return; sujetsSync = GAME + me.id; const jeu = GAME;
    apiQuiz('sujets', { jeu, s: sujets() }).then(o => {
      if (!o || !o.s) return; const T = load('quizSujets', {}), avant = JSON.stringify(T[jeu] || {});
      T[jeu] = o.s; if (JSON.stringify(o.s) !== avant) { save('quizSujets', T); if (window.CallItPortes) CallItPortes.refaire(); }
    }).catch(() => {});
  }
  /* La première question est posée sur l'accueil (02/01/2027 : « ça donne pas trop envie de jouer ») : y répondre, c'est déjà jouer.
     La partie préparée ici est celle qui s'ouvre ; la première carte est une belle illustration et sa réponse tient en deux mots. */
  let PRET = null, tours = 0; // { cle, n, qs, jeton }
  function premiere(type, id, autre) { // autre : l'image de la première carte n'arrive pas, en préparer une autre
    const n = Math.min(NIV_S, reussis(type, id) + 1), cle = [GAME, type, id, n, UI].join('|');
    if (autre || !PRET || PRET.cle !== cle) {
      const qs = questionsSujet(type, String(id), n), i = qs.findIndex(q => /^(annee|ill|num)$/.test(q.t)); if (i < 0) return null;
      qs.unshift(...qs.splice(i, 1)); PRET = { cle, n, qs, jeton: cle + '|' + signature(qs) };
    }
    const q = PRET.qs[0]; return { jeton: PRET.jeton, c: q.cartes[0], txt: q.txt, reps: q.opts.map(o => o.l) };
  }
  const reussis = (type, id) => (sujets()[cleSujet(type, id)] || [0])[0];
  // Le sujet à proposer : celui qu'on a commencé sans le finir, sinon un qu'on n'a pas encore réussi en entier
  function sujetDe(type, ids, tirage) {
    synchroSujets(); const S = sujets(), de = id => S[cleSujet(type, id)] || [0, 0], reste = ids.filter(id => de(id)[0] < NIV_S);
    const commences = reste.filter(id => de(id)[0]).sort((a, b) => de(b)[1] - de(a)[1]);
    return commences.length ? commences[0] : tirage(reste.length ? reste : ids);
  }
  function finSujet() {
    const s = P.sujet; P.reussi = P.res.bonnes >= Math.ceil(P.qs.length * .8);
    if (P.reussi) {
      const T = load('quizSujets', {}), G = T[P.jeu] = T[P.jeu] || {}, k = cleSujet(s.type, s.id);
      G[k] = [Math.max((G[k] || [0])[0], P.nivS), Date.now()]; save('quizSujets', T); synchroSujets(true);
    }
    P.suite = P.reussi && P.nivS === NIV_S && window.CallItPortes ? CallItPortes.suivant(s.type) : null;
    if (P.suite) save('quizSuite', [jourUTC(), P.jeu, P.suite.type]); // l'accueil le propose jusqu'à ce soir
    if (window.CallItPortes) CallItPortes.refaire(); // le bloc de l'accueil est prêt au retour
  }
  function questionsSujet(type, id, niv) {
    const L = pool().cartes.filter(c => (type === 'dex' ? String(c.dex) === id : type === 'ill' ? String(c.i) === id : c.set.id === id));
    const cle = cleSujet(type, id), dejaVues = SVUS.get(cle) || new Set(), devant = l => [...l.filter(c => !dejaVues.has(c.key)), ...l.filter(c => dejaVues.has(c.key))]; // une carte ne revient que s'il n'en reste plus d'autre
    const graine = 's|' + Date.now() + '|' + Math.random(), r = rng(graine);
    const ordre = devant(melange(L, r)), cheres = devant(melange(L.filter(c => price(c) >= 2), r)), pris = new Set(), out = [], prend = l => { while (l.length) { const c = l.shift(); if (!pris.has(c.key)) return c; } return null; };
    // La première question s'affiche en grand sur l'accueil : d'abord les illustrations rares, puis les cartes simples au dessin encadré.
    const im = ordre.filter(nette), belles = devant([...im.filter(c => AR_SIR.has(rar(c))), ...im.filter(c => !AR_SIR.has(rar(c)))]);
    for (const t of [...SUJET[type][niv - 1], 'annee', 'set', 'num', 'ill', 'num', 'ill', 'num', 'ill']) {
      if (out.length === 5) break; if (t === 'set' && type === 'set' || t === 'annee' && type === 'set') continue;
      for (let q = null, n = 0; !q && n < 20; n++) {
        const a = t === 'cote' ? prend(cheres) : (!out.length && prend(belles)) || prend(ordre), b = t === 'cote' && a ? cheres.find(c => !pris.has(c.key) && Math.max(price(a), price(c)) / Math.min(price(a), price(c)) >= 1.5) : null; if (!a || (t === 'cote' && !b)) break;
        q = t === 'cote' ? qCote(a, b) : t === 'ill' ? qIll(a, r) : t === 'annee' ? qAnnee(a, r) : t === 'set' ? qSet(a, r) : qNum(a, r);
        if (q) { q.cartes.forEach(c => pris.add(c.key)); out.push(q); }
      }
    }
    SVUS.set(cle, new Set([...dejaVues, ...pris]));
    return out;
  }
  const titreSujet = s => (s.type === 'dex' ? speciesName(+s.id) : s.type === 'ill' ? DB.ills[+s.id] : setName(DB.sets.find(x => x.id === s.id))) || F('Quiz');
  /* La partie a sa propre adresse, #/quiz/partie (30/12/2026 : « on peut pas revenir en arrière quand on lance le quiz ») : la flèche
     et le retour du téléphone ramènent à la page d'où l'on vient. Le défi du jour n'est plus perdu quand on le quitte :
     ses réponses sont gardées sur l'appareil et on le reprend à la question où on s'était arrêté. */
  let depuisQuiz = false; // la page d'avant la partie est la page Quiz (sinon l'accueil)
  function adresse(h) { history.replaceState(history.state, '', h); navPile[navPile.length - 1] = lastRoute = h; }
  function entrerPartie(dehors) {
    if (enJeu()) return;
    if (dehors) { depuisQuiz = false; adresse('#/quiz/partie'); return; }
    const avant = location.hash; depuisQuiz = parseHash().parts.length === 1;
    navHaut.set(avant, window.scrollY); history.pushState(null, '', '#/quiz/partie'); navSuivre('#/quiz/partie', avant); lastRoute = '#/quiz/partie';
  }
  function sortir() { P = null; if (navDepth > 0) { goingBack = true; history.back(); } else versPageQuiz(); }
  function versPageQuiz() { P = null; if (enJeu() && depuisQuiz) { goingBack = true; history.back(); } else { adresse('#/quiz'); draw(); window.scrollTo(0, 0); } }
  const signature = qs => h32(qs.map(q => q.t + q.cartes.map(c => c.key) + (q.a == null ? '' : q.a) + q.opts.map(o => o.l)).join('|'));
  function pause() { const d = load('quizPause', {})[GAME]; return d && d.jour === jourUTC() && !defiDuJour() ? d : null; }
  function garderDefi() {
    if (!P || P.mode !== 'defi') return;
    const D = load('quizPause', {}); if (P.fini) delete D[P.jeu]; else D[P.jeu] = { jour: P.jour, sig: signature(P.qs), rep: P.rep, tk: P.tk || null };
    save('quizPause', D);
  }
  // Ticket des points : valable une heure sur le serveur, redemandé si la pause a été plus longue
  function ticketDefi(tk) {
    if (!me) return null;
    if (tk && tk.qui === me.id && Date.now() - tk.le < 3000e3) { P.tk = tk; return Promise.resolve(tk.t); }
    const partie = P, qui = me.id;
    return apiQuiz('debut', { jeu: GAME, niv: 0 }).then(t => { if (t && t.ticket) { partie.tk = { t, qui, le: Date.now() }; if (P === partie && partie.rep.length && !partie.fini) garderDefi(); } return t; }).catch(() => null);
  }
  function demarrer(mode, niv, puis, dehors) {
    if (mode === 'defi' && defiDuJour()) { draw(); return; }
    const go = () => {
      let cartes = null;
      if (mode === 'sujet') {
        const n = Math.min(NIV_S, reussis(niv.type, niv.id) + 1), pret = PRET && PRET.cle === [GAME, niv.type, niv.id, n, UI].join('|') ? PRET : null, qs = pret ? pret.qs : questionsSujet(niv.type, niv.id, n);
        if (pret) { PRET = null; tours++; }
        if (qs.length < 3) { toast(F('Pas assez de cartes pour ce thème.')); return; }
        P = { mode, sujet: niv, nivS: n, jeu: GAME, qs, i: 0, rep: [], t0: 0, fini: false, choisi: -1, sel: -1 };
        precharger(0); if (window.CallItEtape) CallItEtape('quiz/sujet-' + niv.type + '-niveau' + n + '/' + GAME);
        entree(dehors);
        // Réponse touchée sur l'accueil : seulement si c'est bien la question affichée (un ancien accueil gardé ouvre la partie sans répondre)
        if (pret && niv.jeton === pret.jeton && niv.rep >= 0) { P.vue = true; P.sel = niv.rep; repondre(niv.rep); }
        if (pret && window.CallItPortes) setTimeout(CallItPortes.refaire, 600); // une autre question attend sur l'accueil
        return;
      }
      if (mode === 'niv') {
        const seed = 'n|' + niv + '|' + Date.now() + '|' + Math.random();
        const qs = tirer(seed, 'niv' + niv, niv === 4 ? cartesAnciennes() : null, false);
        if (qs.length < N_Q) { toast(F('Pas assez de cartes pour ce niveau.')); return; }
        P = { mode, niv, jeu: GAME, qs, i: 0, rep: [], t0: 0, fini: false, choisi: -1, sel: -1 };
        P.ticket = me ? apiQuiz('debut', { jeu: GAME, niv }).catch(() => null) : null;
        precharger(0);
        if (window.CallItEtape) CallItEtape('quiz/niveau' + niv + '/' + GAME);
        entree(dehors); return;
      }
      if (mode !== 'defi' && reglages.cartes === 'collection') {
        const ks = new Set(collection.map(it => it.key)); cartes = CARDS.filter(c => ks.has(c.key) && !c.x);
        if (cartes.length < 12) { toast(F('Il faut au moins 12 cartes de ce jeu dans ta collection.')); return; }
      }
      const si = mode !== 'defi' && reglages.cartes === 'set' ? setChoisi() : -1;
      if (si >= 0) cartes = pool().parSet.get(si) || [];
      const seed = mode === 'defi' ? 'defi|' + jourUTC() + '|' + GAME : 'e|' + Date.now() + '|' + Math.random();
      const qs = tirer(seed, mode === 'defi' ? 'tout' : reglages.theme, cartes, si >= 0);
      if (qs.length < 3) { toast(F('Pas assez de cartes pour ce thème.')); return; }
      P = { mode, jeu: GAME, qs, i: 0, rep: [], t0: 0, fini: false, choisi: -1, sel: -1 };
      let d = null;
      if (mode === 'defi') {
        d = pause(); if (d && d.sig !== signature(qs)) d = null;
        P.jour = jourUTC(); if (d) { P.rep = d.rep; P.i = Math.min(d.rep.length, qs.length - 1); }
        P.ticket = ticketDefi(d && d.tk);
      }
      precharger(P.i);
      if (window.CallItEtape) CallItEtape('quiz/' + mode + '/' + GAME);
      if (d && d.rep.length >= qs.length) { entrerPartie(dehors); finir(); return; }
      entree(dehors); if (puis) puis();
    };
    if (PKM && !CAMEOS) loadCameos().then(go); else go();
  }
  // Début de partie : haut de page, fond sombre posé tout de suite, seuls la question, la carte et les réponses glissent
  function entree(dehors) {
    entrerPartie(dehors); window.scrollTo(0, 0); draw(); if (calme()) return;
    app.classList.remove('qz-in'); void app.offsetWidth; app.classList.add('qz-in'); setTimeout(() => app.classList.remove('qz-in'), 450);
    if (!dehors) geste(true); // depuis l'accueil, les deux cartes viennent déjà de se retourner
  }
  // Images de la question et de la suivante chargées d'avance : le chrono ne part qu'une fois la carte affichée
  function precharger(i) {
    for (const q of P.qs.slice(i, i + 2)) for (const c of q.cartes) {
      const m = /src="([^"]+)"/.exec(cimg(c, { big: true })); if (m) { const im = new Image(); im.src = m[1].replace(/&amp;/g, '&'); }
    }
    // Question du numéro : quelques cartes du même set défilent avant la bonne (geste())
    if (!calme()) for (const q of P.qs.slice(i, i + 2)) if (q.t === 'num' && !q.file) q.file = melange((pool().parSet.get(q.cartes[0].s) || []).filter(c => c !== q.cartes[0] && hasImg(c)), Math.random).slice(0, 5)
      .map(c => { const im = new Image(), m = /src="([^"]+)"/.exec(cimg(c, {})); if (m) im.src = m[1].replace(/&amp;/g, '&'); return { c, im }; });
    // Couleurs de la nébuleuse des questions suivantes lues d'avance : le fondu part tout de suite
    for (const q of P.qs.slice(i, i + 2)) { const c = q.cartes && q.cartes[0]; if (c && q.t !== 'cote') teintesDe(c); }
  }
  // Pas de chrono (06/12 : « ça met trop de stress ») : on note seulement le temps mis, pour départager les égalités
  function lancerChrono() { P.t0 = performance.now(); P.choisi = -1; P.sel = -1; }
  // Toucher une réponse la choisit ; « Valider » la confirme (un toucher seul validait sans le vouloir)
  function choisir(k) {
    if (!P || P.fini || P.choisi !== -1 || !P.t0 || performance.now() - (P.vu || 0) < 350) return;
    // 13/12/2026 (revue des écrans) : un seul toucher pour répondre, comme dans les quiz modernes ; le temps compte dès l'affichage
    P.sel = k; repondre(k);
  }
  function repondre(k) {
    if (!P || P.fini || P.choisi !== -1 || !P.t0 || k < 0) return;
    const q = P.qs[P.i], ms = Math.min(MAX_MS, Math.max(P.vue && !P.i ? 3000 : 0, Math.round(performance.now() - P.t0))), ok = q.opts[k].ok;
    const pts = ok ? 100 * q.x : 0;
    P.choisi = k; P.repondu = performance.now(); P.rep.push({ ok, ms, pts }); garderDefi();
    if (P.mode === 'defi' && P.i === 0 && q.t === 'cote' && window.CallItPortes) { CallItPortes.compter(ok ? 'a' : 'b'); save('quizVu', GAME + jourUTC()); } // « … % de bonnes réponses » sur l'accueil
    P.mot = petitMot(ok);
    const avant = P.rep.slice(0, -1).reduce((a, r) => a + r.pts, 0);
    redraw();
    if (!ici()) return;
    const sc = app.querySelector('.qz-score');
    if (sc && pts && !calme()) { const t0 = performance.now(), fin = avant + pts; sc.classList.add('qz-score-on'); const pas = t => { const x = Math.min(1, (t - t0) / 600); sc.textContent = nb(Math.round(avant + pts * (1 - Math.pow(1 - x, 3)))); if (x < 1) requestAnimationFrame(pas); else { sc.textContent = nb(fin); sc.classList.remove('qz-score-on'); } }; sc.textContent = nb(avant); requestAnimationFrame(pas); }
    const su = app.querySelector('[data-qz="suivante"]');
    if (su) { const b = su.getBoundingClientRect(); if (b.bottom > innerHeight - 80) setTimeout(() => su.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth', block: 'nearest' }), 250); }
  }
  // Petites phrases après chaque réponse : une dizaine par moment de la série (début, retour, 2, 3, 4 et plus ; même chose pour les ratées).
  // {0} = nombre d’affilée, {1} = nom du jeu, {2} = questions restantes.
  const MOTS = {
    "okDebut": [
    "Ok, ça commence bien.",
    "Premier essai, première réussite.",
    "On sent que t’as révisé.",
    "Échauffement réussi.",
    "Ça démarre fort.",
    "Joli, ça sent la collection bien rangée.",
    "Pas mal pour un début.",
    "Toi, tu connais tes classiques.",
    "Ça part bien, garde le rythme.",
    "Premier point dans la poche."
    ],
    "okRetour": [
    "Voilà, c’est mieux.",
    "Ah, te revoilà.",
    "Ah, le réveil a sonné.",
    "Ça va mieux comme ça.",
    "Le retour du boss.",
    "On respire.",
    "Tu vois, quand tu veux.",
    "Ouf, on y a cru.",
    "La remontada commence.",
    "Bien rattrapé."
    ],
    "ok2": [
    "T’es en forme aujourd’hui.",
    "Deux de suite, ça chauffe.",
    "Tu dors avec tes classeurs ?",
    "Même pas besoin de la loupe.",
    "Tu connais ton sujet.",
    "On sent l’habitude.",
    "Ça enchaîne.",
    "Rien ne t’arrête.",
    "Propre, comme une carte sous sleeve.",
    "Ton classeur est fier de toi."
    ],
    "ok3": [
    "Tu triches ou t’es juste un boss ?",
    "Trois d’affilée, rien que ça.",
    "Encyclopédie ambulante.",
    "Tu as appris le set par cœur ?",
    "Les autres peuvent trembler.",
    "T’as la base de cartes dans la tête ?",
    "Ça devient sérieux.",
    "Le classement du jour te regarde.",
    "On appelle ça une série.",
    "Niveau gradé 10."
    ],
    "ok4": [
    "Tu es tellement en feu que quand tu cliques sur une bonne réponse, ça me brûle.",
    "{0} d’affilée. Laisse un peu de cartes aux autres.",
    "{0} de suite. Je vais vérifier tes poches.",
    "Arrête, tu vas casser le quiz.",
    "{0} d’affilée. C’est plus un quiz, c’est une démo.",
    "Quelqu’un peut l’arrêter ?",
    "Tu as dessiné les cartes toi-même ?",
    "Je n’ai plus de compliments en stock.",
    "Légende vivante.",
    "Le classement du jour tremble.",
    "On n’arrête plus le train.",
    "{0} de suite. Tu fais quoi ce soir ? Rien, tu révises.",
    "Tes cartes devraient payer un loyer dans ta tête.",
    "Même les illustrateurs ne savent pas tout ça.",
    "Tu as un abonnement aux bonnes réponses ?",
    "{0} d’affilée. Je préviens la sécurité.",
    "Là, c’est carrément gradé 10 gemme.",
    "Tu as ouvert tous les boosters du monde ?",
    "Ça sent le brûlé par ici.",
    "Respect. Vraiment."
    ],
    "koDebut": [
    "Aïe. Ça commence fort.",
    "Petit échauffement raté.",
    "On va dire que c’était pour tester.",
    "Pas de panique, il en reste plein.",
    "Départ au ralenti.",
    "Tu viens de te réveiller ?",
    "Bon, on oublie celle-là.",
    "Faux départ.",
    "Ça commence mal, ça finira bien.",
    "Même les pros ratent la première."
    ],
    "koChute": [
    "Aïe.",
    "C’était si bien parti…",
    "Même un PSA 1 a ses fans.",
    "Celle-là n’était pas dans ton classeur.",
    "Ça arrive même aux légendes.",
    "Petite rayure sur le score.",
    "La série s’arrête là.",
    "Celle-là, tu ne l’as pas vue venir.",
    "Un peu trop de confiance ?",
    "On dira que c’était un test."
    ],
    "ko2": [
    "Encore raté.",
    "Deux de suite, ça devient une habitude.",
    "Retourne ouvrir quelques boosters.",
    "On révise ce soir ?",
    "Tu les choisis au hasard ?",
    "Ton classeur n’a rien vu.",
    "Ça glisse, ça glisse.",
    "Concentre-toi, je crois en toi.",
    "Pas ton set préféré, on dirait.",
    "Respire, ça va revenir."
    ],
    "ko3": [
    "Tu y connais vraiment quelque chose à {1} ?",
    "On va dire que tu fais exprès.",
    "{0} d’affilée. Tu joues les yeux fermés ?",
    "Tu as prêté ton téléphone à ton petit frère ?",
    "Je commence à m’inquiéter.",
    "{0} ratées. C’est presque un talent.",
    "Tente au hasard, on ne sait jamais.",
    "Ta collection va porter plainte.",
    "Allez, une seule bonne et on n’en parle plus.",
    "Tu joues bien à {1}, là ?",
    "T’as de la chance que je ne puisse pas partager ton résultat pour faire rire tes potes."
    ],
    "perfect": [
    "Le sans-faute est en vue.",
    "Plus que {2} pour le sans-faute. Ne tremble pas.",
    "{2} de plus et c’est parfait. Pas de pression.",
    "Le perfect te tend les bras.",
    "Je retiens mon souffle. Plus que {2}.",
    "Toujours zéro faute. Tiens bon.",
    "Sans faute jusqu’ici. Le classement t’attend.",
    "Plus que {2}. On ne regarde pas en bas.",
    "Un sans-faute ? Ce serait beau.",
    "Plus que {2} marches avant la légende."
    ]
    };
  // Réactions dessinées pour CallIt! (pixel art, reactions-quiz/), une liste par moment de la série.
  const REACTIONS = {"okDebut": ["chat-cool", "chat-vibe", "chat-poli", "renard-clin", "canard-costume", "hamster-lunettes"], "okRetour": ["beagle-ouf", "chat-tempe", "hibou-reveil", "mouton-ouf", "tortue-victoire", "poussin-phenix"], "ok2": ["chat-bongo", "capybara-stonks", "corgi-diplome", "chat-hacker", "loutre-jongle"], "ok3": ["chien-fier", "shiba-regard", "singe-detective", "chevre-couronne", "chat-monocle", "bouledogue-cool"], "ok4": ["lion-en-feu", "shiba-muscle", "chat-cerveau-galaxie", "chat-yeux-laser", "ours-surf", "hamster-fusee"], "perfect": ["carte-qui-transpire", "chien-deux-boutons", "chien-panik", "suricate-apnee", "souris-funambule", "lapin-ongles"], "koDebut": ["raton-console", "chat-tout-va-bien", "chat-huh", "pigeon-perdu", "paresseux-banane", "chien-reveil", "chat-canape"], "koChute": ["hamster-choque", "singe-gene", "chat-verre", "phoque-facepalm", "canard-glisse", "chien-glace"], "ko2": ["chat-pleure-pouce", "raton-console", "shiba-triste", "chiot-couverture", "lama-blase", "grenouille-pluie", "panda-cache"], "ko3": ["chat-calcule", "chat-choque", "chat-salade", "raton-poubelle", "poisson-vide", "carlin-livre", "hamster-aide"], "fin": ["chevre-couronne"]};
  function reaction(k, premiere) {
    const L = REACTIONS[k] || []; if (!L.length) return '';
    P.vus = P.vus || [];
    // jamais la même image que celle de l'anecdote affichée juste au-dessus
    const q = P.qs[P.i], deja = q && q.t === 'anec' ? anecImgQ() : '';
    const libres = L.filter(n => !P.vus.includes(n) && n !== deja), choix = libres.length ? libres : L.filter(n => n !== deja).length ? L.filter(n => n !== deja) : L;
    const n = premiere && libres.includes(L[0]) ? L[0] : choix[Math.floor(Math.random() * choix.length)];
    P.vus.push(n);
    return n;
  }
  function petitMot(ok) {
    let serie = 0;
    for (let i = P.rep.length - 1; i >= 0 && P.rep[i].ok === ok; i--) serie++;
    if (ok && serie === P.qs.length) { P.image = reaction('fin'); return F('Sans faute. Respect.'); }
    const premiere = P.rep.length === 1;
    const reste = P.qs.length - P.rep.length;
    // Que des bonnes réponses et plus que 1 à 3 questions : le sans-faute est en vue.
    const k = ok && serie === P.rep.length && reste >= 1 && reste <= 3 ? 'perfect' : ok ? (premiere ? 'okDebut' : serie === 1 ? 'okRetour' : serie === 2 ? 'ok2' : serie === 3 ? 'ok3' : 'ok4')
      : (premiere ? 'koDebut' : serie === 1 ? 'koChute' : serie === 2 ? 'ko2' : 'ko3');
    P.dits = P.dits || [];
    const L = MOTS[k], libres = L.filter(m => !P.dits.includes(m)), choix = libres.length ? libres : L;
    // La toute première phrase d'une série forte est toujours la première de la liste.
    const force = !P.dits.some(d => L.includes(d)) && (k === 'ok3' || k === 'ok4' || k === 'ko2' || k === 'ko3');
    const m = force ? L[0] : choix[Math.floor(Math.random() * choix.length)];
    P.dits.push(m);
    P.image = reaction(k, force && m === L[0]);
    return F(m, serie, GI.name, reste);
  }
  // 02/01/2027 (« des petites animations dans ce genre-là ») : la carte arrive d'une façon qui va avec la question. Comme dans le
  // duel de l'accueil : de vraies cartes, un seul mouvement d'environ une seconde, sans voile. On peut répondre tout de suite.
  // Répondre redessine l'écran : le mouvement reprend alors où il en était.
  let GE = null; // { p, i, t0 }
  const TOURNE = 'cubic-bezier(.3, .2, .15, 1)', RECULE = 'cubic-bezier(.5, 0, .1, 1)';
  const DUREE_G = { cote: 900, set: 1250, num: 1600, annee: 1100, ill: 1150, cameo: 1500, promo: 800 };
  function geste(depart) {
    const q = P && !P.fini && P.qs[P.i]; if (!q || calme() || !app.animate) return;
    if (depart) GE = { p: P, i: P.i, t0: performance.now() };
    if (!GE || GE.p !== P || GE.i !== P.i) return;
    const a = performance.now() - GE.t0, d = DUREE_G[q.t], z = app.querySelector('.qz-q'); if (!d || !z || a >= d) return;
    app.classList.toggle('qz-g', q.t === 'cote' || q.t === 'annee' || q.t === 'num' || q.t === 'promo'); setTimeout(() => app.classList.remove('qz-g'), 600);
    const joue = (e, k, o) => { const an = e.animate(k, { duration: d, fill: 'both', ...o }); an.currentTime = a; an.finished.then(() => an.cancel(), () => {}); return an; };
    const dos = (e, s) => { const m = document.createElement('img'); m.className = 'qz-dos'; m.alt = ''; m.src = surSite('img/dos-callit.webp'); m.style.cssText = `left:${e.offsetLeft}px;top:${e.offsetTop}px;width:${e.offsetWidth}px;height:${e.offsetHeight}px`; if (s) e.before(m); else e.after(m); setTimeout(() => m.remove(), d - a); return m; };
    // Le dos puis la face : deux feuilles dos à dos qui tournent ensemble, de la tranche (où finit la carte d'avant) jusqu'à la face
    const tour = (e, sens, tours, o = {}, loin = 1) => { const f = (x, s) => ({ transform: `perspective(900px) scale(${s}) rotateY(${x * sens}deg)` });
      e.style.backfaceVisibility = e.style.webkitBackfaceVisibility = 'hidden';
      joue(e, [f(-tours, loin), f(0, 1)], { easing: TOURNE, ...o }); joue(dos(e), [f(180 - tours, loin), f(180, 1)], { easing: TOURNE, ...o }); };
    const file = () => { const s = z.querySelector('.qz-scene'); s.classList.add('qz-file'); setTimeout(() => s.classList.remove('qz-file'), d - a); }; // rien ne dépasse de la nébuleuse
    const c = z.querySelector('.qz-carte'), im = c && c.querySelector('.cimg');
    if (q.t === 'cote') z.querySelectorAll('.qz-choix-carte .cimg').forEach((e, i) => tour(e, i ? 1 : -1, 270)); // les deux ensemble, comme à l'accueil
    else if (!c || !im) return;
    else if (q.t === 'annee') tour(c, -1, 270, {}, .25); // de loin, comme du passé
    else if (q.t === 'set') { // la carte du dessus d'un paquet
      for (const n of [3, 2, 1]) joue(dos(c, true), [{ transform: `translate(${n * 7}px, ${n * 5}px) rotate(${n * 2.5}deg)` }, { transform: `translate(${n * 7}px, ${n * 5}px) rotate(${n * 2.5}deg)`, offset: .42 }, { transform: 'none' }], { easing: 'ease-in-out' });
      // elle se soulève pour se retourner : elle ne passe jamais à travers le paquet
      const o = { duration: 900, delay: 240, easing: TOURNE }, leve = f => Array.from({ length: 21 }, (_, n) => { const u = n / 20, h = Math.sin(Math.PI * u); return { transform: `perspective(1400px) translateY(${-6 * h}%) scale(${1 + .1 * h}) rotateY(${f + 180 * u}deg)` }; });
      c.style.backfaceVisibility = c.style.webkitBackfaceVisibility = 'hidden'; joue(c, leve(180), o); joue(dos(c), leve(0), o);
    } else if (q.t === 'num') { // les vraies cartes du set défilent, ralentissent, et s'arrêtent sur elle : un seul mouvement, rien ne se croise
      const l = (q.file || []).filter(x => x.im.complete && x.im.naturalWidth), N = l.length, lisse = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
      if (N < 3) { app.classList.remove('qz-g'); return; } // images pas encore là : le tour de carte habituel
      file();
      const pas = k => Array.from({ length: 41 }, (_, n) => { const u = n / 40, s = -1.5 + (N + 1.5) * (1 - Math.pow(1 - u, 3)), x = k - s - (k < N ? .6 * lisse((u - .45) / .55) : 0), b = Math.max(-1.6, Math.min(1.6, x));
        return { transform: `perspective(1100px) translateX(${x * 108}%) rotateY(${-b * 24}deg) scale(${1 - Math.abs(b) * .1})` }; });
      l.forEach((x, k) => { const m = document.createElement('div'); m.className = 'qz-carte cache qz-pas'; m.innerHTML = cimg(x.c, { eager: true }) + '<span class="qz-bande">?</span>'; m.querySelectorAll('img').forEach(y => y.classList.add('qz-vu')); c.after(m); joue(m, pas(k)); });
      joue(c, pas(N)); setTimeout(() => { z.querySelectorAll('.qz-pas').forEach(m => m.remove()); }, d - a);
    }
    else if (q.t === 'promo') joue(c, [{ transform: 'translate(70%, 150%) rotate(32deg)' }, { transform: 'none' }], { easing: 'cubic-bezier(.15, .8, .25, 1)' }), file(); // distribuée : elle glisse jusqu'à nous, comme donnée à la main
    else { // l'illustration d'abord, puis la carte entière ; pour un caméo, le regard se promène dans le dessin avant de reculer
      im.style.transformOrigin = '50% 29%'; const g = (x, y, s) => ({ transform: `translate(${x}%, ${y}%) scale(${s})` });
      if (q.t === 'ill') joue(im, [{ ...g(0, 0, 2.6) }, { ...g(0, 0, 2.6), offset: .28, easing: RECULE }, g(0, 0, 1)]);
      else { // le regard passe de droite à gauche et recule en même temps, sans arrêt
        const li = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
        joue(im, Array.from({ length: 41 }, (_, n) => { const u = n / 40, k = 1 - li((u - .3) / .7); return g(-62 * k * Math.cos(Math.PI * li(u / .8)), 0, 1 + 1.8 * k); }));
      }
    }
  }
  function suivante() {
    if (!P || P.choisi === -1 || performance.now() - (P.repondu || 0) < 400) return;
    if (P.i + 1 >= P.qs.length) return finir();
    // 13/12/2026 (« pas fluide ») : on remonte d'abord en douceur, puis la nouvelle carte et les réponses glissent ;
    // le fond (nébuleuse) reste en place et change de couleur en fondu
    // 13/12/2026 (« tourner la carte et l'autre apparaît ») : la carte tourne d'un quart de tour, la suivante finit le tour
    const go = () => { P.i++; P.t0 = 0; P.choisi = -1; P.sel = -1; precharger(P.i + 1); if (enJeu()) { draw(); if (!calme()) { app.classList.remove('qz-in'); void app.offsetWidth; app.classList.add('qz-in', 'qz-flip'); setTimeout(() => app.classList.remove('qz-in', 'qz-flip'), 520); geste(true); } } };
    if (P.passe) return; P.passe = true;
    const fin = () => {
      const cd = app.querySelector('.qz-q .qz-cadre');
      if (!cd || calme() || !cd.animate) { P.passe = false; go(); return; }
      // 14/12/2026 (« fallait faire la transition entre deux questions ») : un seul tour de carte continu, en perspective : elle
      // accélère jusqu'à se présenter par la tranche, la question suivante est dessinée à ce moment-là (invisible), puis la
      // nouvelle carte finit le tour à la même vitesse et ralentit ; seuls les textes passent en fondu
      app.querySelectorAll('.qz-q .qz-tete, .qz-q .qz-bas').forEach(e => e.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-14px)' }], { duration: 230, easing: 'ease-in', fill: 'forwards' }));
      const a = cd.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }], { duration: 250, easing: 'cubic-bezier(.55, 0, 1, .45)', fill: 'forwards' });
      a.onfinish = () => { P.passe = false; go(); };
    };
    if (window.scrollY > 4 && !calme()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const t0 = performance.now(), att = () => (window.scrollY <= 2 || performance.now() - t0 > 600 ? fin() : requestAnimationFrame(att)); requestAnimationFrame(att);
    } else { window.scrollTo(0, 0); fin(); }
  }
  function finir() {
    P.fini = true;
    const score = P.rep.reduce((s, r) => s + r.pts, 0), bonnes = P.rep.filter(r => r.ok).length, ms = Math.round(P.rep.reduce((s, r) => s + r.ms, 0) / Math.max(1, P.rep.length));
    P.res = { jour: jourUTC(), score, bonnes, n: P.qs.length, ms, rep: P.rep.map(r => (r.ok ? 1 : 0)),
      recap: P.qs.map((q, i) => ({ k: (q.t === 'cote' ? q.opts.slice().sort((x, y) => y.ok - x.ok).map(o => o.c) : q.cartes).map(c => c.key), b: q.opts.find(o => o.ok).l, t: q.t, dex: q.dex, a: q.a, ok: P.rep[i] ? P.rep[i].ok : false, ms: P.rep[i] ? P.rep[i].ms : 0 })) };
    if (P.mode === 'defi') { const D = defis(); D[P.jeu] = P.res; save('quizDefi', D); garderDefi(); envoyer(P.res); }
    if (P.mode === 'defi' || P.mode === 'niv') finNiveau();
    if (P.mode === 'sujet') finSujet();
    if (ici()) { draw(); window.scrollTo(0, 0); }
  }

  // ---------- Classement du jour (Supabase, table quiz_scores) ----------
  let CL = null, clCharge = '', pseudoQ; // CL : { jeu, jour, lignes: [{ rang, pseudo, score, moi }] } ou { erreur }
  async function client() { return typeof supa === 'function' ? supa() : null; }
  async function envoyer(res) {
    try {
      const c = await client(); if (!c || !me) return;
      await c.from('quiz_scores').insert({ jeu: GAME, jour: res.jour, score: res.score, bonnes: res.bonnes, temps_ms: res.ms });
      clCharge = ''; chargerClassement(true);
    } catch (e) { /* hors ligne : le score reste sur l'appareil */ }
  }
  async function chargerClassement(force) {
    const k = GAME + '|' + jourUTC();
    if (!force && clCharge === k) return;
    clCharge = k;
    try {
      const c = await client(); if (!c) return;
      const { data, error } = await c.rpc('quiz_classement', { p_jeu: GAME, p_jour: jourUTC() });
      CL = error ? { erreur: true, jeu: GAME } : { jeu: GAME, jour: jourUTC(), lignes: data || [] };
      if (me && pseudoQ === undefined) { const r = await c.from('sl_profils').select('pseudo').eq('user_id', me.id).maybeSingle(); pseudoQ = (r.data && r.data.pseudo) || null; }
    } catch (e) { CL = { erreur: true, jeu: GAME }; }
    if (ici() && (!enJeu() || !P || P.fini)) draw();
  }
  function blocClassement(court) {
    if (!CL || CL.jeu !== GAME) return `<div class="panel qz-bloc"><h2 class="h2">${esc(F('Classement du jour'))}</h2><p class="small" style="margin:8px 0 0">${esc(F('Chargement…'))}</p></div>`;
    if (CL.erreur) return '';
    const L = CL.lignes || [], top = L.filter(l => l.rang <= (court ? 3 : 20)), moi = L.find(l => l.moi && l.rang > (court ? 3 : 20));
    const ligne = l => `<div class="qz-cl${l.moi ? ' moi' : ''}"><span class="n">${l.rang}</span><span class="p">${esc(l.moi ? F('Toi') : l.pseudo)}</span><span class="s">${esc(nb(l.score))}</span></div>`;
    let pied = '';
    if (!me) pied = `<div class="qz-ligne-btn"><button class="btn small" data-qz="compte">${esc(F('Me connecter'))}</button><span class="small">${esc(F('Pour entrer au classement.'))}</span></div>`;
    else if (pseudoQ === null) pied = `<div class="qz-ligne-btn"><a class="btn small" href="#/salles">${esc(F('Choisir un pseudo'))}</a><span class="small">${esc(F('Pour apparaître au classement.'))}</span></div>`;
    return `<div class="panel qz-bloc"><h2 class="h2">${esc(F('Classement du jour'))}</h2>
      ${top.length ? top.map(ligne).join('') + (moi ? ligne(moi) : '') : `<p class="small" style="margin:8px 0 0">${esc(F('Personne n’a encore joué aujourd’hui.'))}</p>`}${pied}</div>`;
  }
  const nb = v => Number(v || 0).toLocaleString(UI === 'en' ? 'en-GB' : UI).replace(/[\u202f\u2009]/g, '\u00a0');

  // « En savoir plus » (11/12) : la carte, son illustrateur, son set, et le Pokémon caché pour un caméo
  const CHEV = '<svg class="ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function liensAnec(i) {
    const a = ANEC[i]; if (!a) return '';
    return `<div class="qz-fiche"><p class="qz-anec-info">${esc(F(a[2]))}</p><a href="${esc(a[3])}" target="_blank" rel="noopener"><span class="k">${esc(F('Source'))}</span><span class="v">${esc(a[4])}</span>${CHEV}</a></div>`;
  }
  // court (13/12/2026 : « ça semble un peu hors sujet ») : sous la réponse, seulement la ligne liée à la question ;
  // le récapitulatif de fin garde tout le bloc
  function liens(cartes, t, dex, a, court) {
    if (t === 'anec') return liensAnec(a);
    // Un petit bloc rangé (libellé à gauche, valeur à droite) : chaque ligne mène à sa page
    const L = [];
    if (t === 'cote') for (const c of cartes) L.push([`#/carte/${encodeURIComponent(c.key)}`, cardName(c), eurC(price(c))]);
    else {
      const c = cartes[0];
      L.push([`#/carte/${encodeURIComponent(c.key)}`, F('Carte'), cardName(c) + ', ' + numTxt(c)]);
      if (ill(c)) L.push([artistHref(ill(c)), F('Illustrateur'), ill(c)]);
      if (c.set) L.push([`#/recherche?set=${c.s}`, F('Set'), setName(c.set) + (annee(c) ? ' (' + annee(c) + ')' : '')]);
      if (t === 'cameo' && dex) L.push([`#/recherche?cameo=${dex}`, F('Caméos'), speciesName(dex)]);
      // Promo : l'occasion d'abord (c'est la réponse), l'illustrateur ne sert à rien ici
      if (t === 'promo' && c.ev) { L.splice(1, ill(c) ? 1 : 0, [`#/recherche?q=${encodeURIComponent(c.ev)}`, F('Occasion'), c.ev]); }
    }
    if (court && t !== 'cote') {
      const garde = { set: F('Set'), ill: F('Illustrateur'), cameo: F('Caméos'), promo: F('Occasion') }[t] || F('Carte');
      const l = L.find(x => x[1] === garde) || L[0]; L.length = 0; if (l) L.push(l);
    }
    return `<div class="qz-fiche">${L.map(([h, k, v]) => `<a href="${h}"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>${CHEV}</a>`).join('')}</div>`;
  }

  // ---------- Écrans ----------
  const ici = () => parseHash().parts[0] === 'quiz';
  const enJeu = () => ici() && parseHash().parts[1] === 'partie';
  const redraw = () => { if (ici()) draw(); };
  const calme = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || (typeof calmMotion === 'function' && calmMotion());
  const avant = () => { const ms = Date.parse(jourUTC() + 'T00:00:00Z') + 86400000 - Date.now(); const mn = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(mn / 60), m = mn % 60; return F('{0} h {1}', h, String(m).padStart(2, '0')); }; // arrondi à la minute du dessus : jamais « 0 h 00 »
  const entete = (titre, act) => `<div class="top">${act || backBtn('#/')}<h1 class="title">${esc(titre)}</h1></div>`;


  // ---------- Niveaux de connaissance (demande du 13/12/2026) ----------
  // 5 niveaux par jeu, du plus simple au plus dur. 7 bonnes sur 10 = niveau validé (1 étoile) et le suivant s'ouvre ;
  // 9 = 2 étoiles, 10 = 3. Avec un compte, chaque étoile gagnée la 1re fois rapporte 2 × n° du niveau en points de grader
  // (cloudflare/points.js, routes /api/quiz/*, 250 points au plus en tout). Sans compte, les étoiles restent sur l'appareil.
  const NIV = [['Les bases', 'Années et cotes'], ['Les sets', 'De quel set vient la carte'], ['Les illustrateurs', 'Qui a dessiné la carte'], ['Les anciennes cartes', 'Les cartes les plus anciennes du jeu'], ['Les numéros', 'Numéro dans le set']];
  const nivTxt = i => (i === 2 && !avecIll() ? ['Les cotes', 'Laquelle a la plus grosse cote ?'] : NIV[i]);
  const etoilesDe = b => (b >= 10 ? 3 : b >= 9 ? 2 : b >= 7 ? 1 : 0);
  const etoiles = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
  const CADENAS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  let NQ = null, nqCharge = '', nivChoisi = null; // NQ : { jeu, etoiles, quiz, max } (serveur si compte, sinon appareil)
  const nivLocaux = () => load('quizNiveaux', {});
  function niveaux() {
    if (me && NQ && NQ.jeu === GAME) return NQ;
    return { jeu: GAME, etoiles: (nivLocaux()[GAME] || [0, 0, 0, 0, 0]).slice(0, 5), local: true };
  }
  const ouvert = (et, n) => n === 1 || (et[n - 2] || 0) > 0;
  function nivCourant(et) {
    if (nivChoisi && ouvert(et, nivChoisi)) return nivChoisi;
    for (let n = 1; n <= 5; n++) if (ouvert(et, n) && !et[n - 1]) return n;
    for (let n = 1; n <= 5; n++) if (et[n - 1] < 3) return n;
    return 5;
  }
  async function apiQuiz(chemin, corps) {
    const j = typeof jetonCompte === 'function' ? await jetonCompte() : null; if (!j) return null;
    const r = await fetch(SHARE_API + '/api/quiz/' + chemin, corps ? { method: 'POST', headers: { authorization: 'Bearer ' + j, 'content-type': 'application/json' }, body: JSON.stringify(corps) } : { headers: { authorization: 'Bearer ' + j }, cache: 'no-store' });
    return r.ok ? r.json() : null;
  }
  function chargerNiveaux() {
    if (!me) return; const k = GAME + '|' + me.id;
    if (nqCharge === k) return; nqCharge = k;
    apiQuiz('moi?jeu=' + GAME).then(o => { if (o && o.etoiles) { NQ = { jeu: GAME, ...o }; if (ici() && !enJeu()) draw(); } }).catch(() => {});
  }
  // Cartes du niveau 4 : celles d'avant 2010 s'il y en a assez, sinon le tiers le plus ancien du jeu
  function cartesAnciennes() {
    const L = pool().cartes, v = L.filter(c => (c.set.date || '9') < '2010');
    if (v.length >= 150) return v;
    return L.slice().sort((x, y) => (x.set.date || '').localeCompare(y.set.date || '')).slice(0, Math.max(40, Math.round(L.length / 3)));
  }
  function blocNiveaux() {
    chargerNiveaux();
    const N = niveaux(), et = N.etoiles, cur = nivCourant(et), tot = et.reduce((x, y) => x + y, 0);
    const pas = NIV.map((_, i) => { const n = i + 1, e = et[i] || 0, ok = ouvert(et, n), cls = (e > 0 ? 'fait' : ok ? 'libre' : 'ferme') + (n === cur ? ' ici' : '');
      return `<button type="button" class="qz-nv ${cls}" ${ok ? `data-qz="nivsel" data-n="${n}"` : 'disabled'} aria-label="${esc(F('Niveau {0}', n) + ' · ' + F(nivTxt(i)[0]))}" aria-pressed="${n === cur}"><span class="r">${ok ? n : CADENAS}</span><span class="e">${e > 0 ? etoiles(e) : n === cur ? esc(F('À jouer')) : '&nbsp;'}</span></button>`; }).join('');
    const pts = !me ? '' // un seul « Me connecter » sur l'écran : celui du classement, plus bas (29/12/2026)
      : N.local ? '' : `<div class="qz-nv-pts">${typeof badgeRang === 'function' && typeof MESP !== 'undefined' && MESP ? `<span class="b">${badgeRang(MESP.rang, 34, true)}</span>` : ''}<span class="small">${esc(N.quiz >= N.max ? F('Le quiz t’a rapporté ses {0} points de grader.', N.max) : F('{0} points de grader gagnés au quiz', N.quiz || 0))}</span><a class="small" href="#/analyses">${esc(F('Mon rang'))}</a></div>`;
    if (me && typeof mespCharger === 'function') mespCharger();
    return `<div class="panel qz-bloc"><div class="qz-nv-tete"><h2 class="h2">${esc(F('Mes niveaux'))}</h2><span class="small">${esc(F(tot > 1 ? '{0} étoiles sur 15' : '{0} étoile sur 15', tot))}</span></div>
      <div class="qz-nvs">${pas}</div>
      <div class="qz-nv-info"><b>${esc(F('Niveau {0}', cur) + ' · ' + F(nivTxt(cur - 1)[0]))}</b><span class="small">${esc(F(nivTxt(cur - 1)[1]))}</span></div>
      <div class="qz-ligne-btn"><button class="btn${defiDuJour() ? ' primary' : ''}" data-qz="niv" data-n="${cur}">${esc(F('Jouer le niveau {0}', cur))}</button><span class="small">${esc(me ? F('7 sur 10 pour passer au niveau suivant, +{0} points par étoile', 2 * cur) : F('7 sur 10 pour passer au niveau suivant'))}</span></div>
      ${pts}</div>`;
  }
  // Fin d'une partie de niveau ou du défi : étoiles gardées sur l'appareil sans compte, points demandés au serveur avec
  function finNiveau() {
    const bonnes = P.res.bonnes;
    if (P.mode === 'niv') {
      const L = nivLocaux(), et = (L[P.jeu] || [0, 0, 0, 0, 0]).slice(0, 5);
      P.avant = (niveaux().etoiles[P.niv - 1]) || 0;
      et[P.niv - 1] = Math.max(et[P.niv - 1] || 0, etoilesDe(bonnes)); L[P.jeu] = et; save('quizNiveaux', L);
      P.apres = Math.max(P.avant, etoilesDe(bonnes));
    }
    if (!me) return;
    const tk = P.ticket, partie = P;
    if (!tk) { partie.pts = { horsLigne: true }; return; }
    partie.pts = { attente: true };
    tk.then(t => {
      if (!t) { partie.pts = { horsLigne: true }; return null; }
      if (!t.compte) { partie.pts = { pasCompte: true }; return null; }
      return apiQuiz('fin', { ticket: t.ticket, bonnes });
    }).then(o => {
      if (o) {
        partie.pts = o;
        if (o.etoiles) { NQ = { jeu: partie.jeu, etoiles: o.etoiles, quiz: o.quiz, max: o.max }; if (partie.mode === 'niv') { partie.avant = o.erreur ? partie.avant : o.avant; partie.apres = o.erreur ? partie.apres : o.apres; } }
        if (typeof MESP !== 'undefined' && o.rang != null) { MESP = null; }
      } else if (partie.pts && partie.pts.attente) partie.pts = { horsLigne: true };
      if (P === partie && ici()) draw();
    }).catch(() => { partie.pts = { horsLigne: true }; if (P === partie && ici()) draw(); });
  }
  const RANGS_N = () => (typeof RANGS_NOMS !== 'undefined' ? RANGS_NOMS : []);
  function lignePoints(x) {
    if (!me) return `<div class="qz-nv-pts fin"><span class="small">${esc(F('Connecte-toi pour gagner des points de grader.'))}</span><button class="btn small" data-qz="compte">${esc(F('Me connecter'))}</button></div>`;
    if (!x || x.attente) return `<div class="qz-nv-pts fin"><span class="small">${esc(F('Calcul des points…'))}</span></div>`;
    let txt;
    if (x.horsLigne) txt = F('Partie jouée hors connexion : pas de points de grader.');
    else if (x.pasCompte) txt = P && P.mode === 'niv' ? F('Tu as déjà joué 3 fois ce niveau aujourd’hui : cette partie ne rapporte pas de points.') : F('Défi déjà compté aujourd’hui.');
    else if (x.erreur === 'vite') txt = F('Partie trop rapide : pas de points de grader.');
    else if (x.gain > 0) {
      const b = typeof badgeRang === 'function' ? `<span class="b">${badgeRang(x.rang, 46, true)}</span>` : '';
      const suite = x.prochain ? F('{0} points pour {1}', x.prochain - x.total, F(RANGS_N()[x.rang + 1] || '')) : '';
      return `<div class="qz-nv-pts fin">${b}<div><b class="gain">${esc(x.gain === 1 ? F('+1 point de grader') : F('+{0} points de grader', x.gain))}</b>${suite ? `<div class="small">${esc(suite)}</div>` : ''}</div></div>`;
    }
    else if (x.quiz >= x.max) txt = F('Le quiz t’a déjà rapporté ses {0} points de grader. Pour monter plus haut, pointe des défauts sur les analyses partagées.', x.max);
    else txt = P && P.mode === 'niv' ? (P.apres > 0 ? F('Pas de nouvelle étoile, pas de nouveaux points.') : F('7 bonnes réponses pour gagner des points.')) : F('7 bonnes réponses pour gagner un point de grader.');
    return `<div class="qz-nv-pts fin"><span class="small">${esc(txt)}</span></div>`;
  }
  function vueNiveauFini(res) {
    const fdp = finDePartie(res), n = P.niv, ok = P.apres > 0, nouveau = P.apres > P.avant;
    const titre = ok ? (nouveau && !P.avant ? F('Niveau {0} validé', n) : F('Niveau {0}', n) + ' · ' + res.bonnes + '/10') : F('Pas encore');
    const sousTitre = P.apres >= 3 ? F('Toutes les étoiles du niveau.') : P.apres === 2 ? F('10 sur 10 pour la 3e étoile.') : P.apres === 1 ? F('9 sur 10 pour la 2e étoile.') : F('7 bonnes réponses pour passer au niveau suivant.');
    const suivant = ok && n < 5;
    return `${entete(F(nivTxt(n - 1)[0]), `<button class="iconbtn" data-qz="sortir" data-back aria-label="Retour">${icon('back')}</button>`)}
      <div class="pad qz-corps">
        <div class="panel qz-bloc qz-res"><div class="qz-rc-st"><div class="aa-bg"></div><figure class="qz-rc ${fdp.ton}" aria-label="${esc(F('{0} sur {1}', res.bonnes, res.n))}"><div class="qz-rc-haut"><b>${esc(F('Niveau {0}', n))}</b><span>${esc(res.bonnes + '/' + res.n)}</span></div><div class="qz-rc-art"><img src="${surSite('reactions-quiz/')}${fdp.img}.png" alt="" width="128" height="128"></div><figcaption>${esc(fdp.mot)}</figcaption><div class="qz-rc-bas"><span>${esc(GI.name)}</span><span>${esc(res.jour.split('-').reverse().slice(0, 2).join('/'))}</span></div></figure></div>
          <div class="qz-res-info"><div class="qz-tot"><b>${esc(titre)}</b></div>
          <div class="qz-nv-gain"><span class="et" aria-label="${esc(F(P.apres > 1 ? '{0} étoiles sur 3' : '{0} étoile sur 3', P.apres))}">${etoiles(P.apres)}</span><span class="small">${esc(sousTitre)}</span></div>
          ${lignePoints(P.pts)}
          <div class="qz-ligne-btn">${suivant ? `<button class="btn primary" data-qz="niv" data-n="${n + 1}">${esc(F('Niveau {0}', n + 1))}</button><button class="btn" data-qz="niv" data-n="${n}">${esc(F('Rejouer'))}</button>` : `<button class="btn primary" data-qz="niv" data-n="${n}">${esc(F('Rejouer'))}</button><button class="btn" data-qz="accueil">${esc(F('Quiz'))}</button>`}</div></div></div>
        RECAP_ICI
      </div>${tabs('quiz')}`;
  }

  function vueAccueil() {
    const d = defiDuJour(), pa = pause();
    // Image du défi (13/12/2026 : « l'image ne donne pas du tout envie de cliquer ») : bandeau nébuleuse en haut du bloc
    const vr = typeof vrCartes === 'function' ? vrCartes(GAME.length * 31 + 7) : [];
    // Aperçu d'une question (son choix du 13/12) : une vraie carte au bas caché et les réponses comme dans le quiz, la bonne en vert
    let art = '';
    if (vr.length === 3) {
      const noms = [], aj = n => { if (n && !noms.includes(n) && !/^(n\/a|unknown)$/i.test(n)) noms.push(n); };
      if (ill(vr[1])) [vr[1], vr[0], vr[2]].forEach(c => aj(ill(c)));
      for (let k = 0; noms.length < 4 && k < 40 && DB.ills && DB.ills.length; k++) aj(DB.ills[(GAME.length * 97 + k * 131) % DB.ills.length]);
      // Jeu sans illustrateur : la question du set (le bandeau restait vide, 24/12/2026)
      if (!avecIll()) { aj(setName(vr[1].set)); for (let k = 0; noms.length < 4 && k < 200; k++) { const n = setName(DB.sets[(GAME.length * 97 + k * 7) % DB.sets.length]); if (n && (n.length < 20 || k > 120)) aj(n); } }
      if (noms.length === 4) {
        const ordre = [noms[1], noms[0], noms[2], noms[3]];
        art = `<div class="qz-ban-b" aria-hidden="true"><span class="qz-bc">${cimg(vr[1], { big: true })}<span class="qz-bande">?</span></span><span class="qz-bopts">${ordre.map((n, k) => `<i${k === 1 ? ' class="ok"' : ''}><b data-noi18n>${k === 1 ? '✓' : 'ABCD'[k]}</b><u>${esc(n)}</u></i>`).join('')}</span></div>`;
      }
    }
    const ban = `<div class="qz-ban">${art}${d ? `<span class="qz-ban-score">${esc(nb(d.score))}</span>` : ''}</div>`;
    const defi = d
      ? `<div class="panel qz-bloc qz-defi-b">${ban}<div class="qz-defi-tx"><h2 class="h2">${esc(F('Défi du jour'))}</h2><p class="small" style="margin:4px 0 0">${esc(F('{0} bonnes réponses sur {1}. Prochain défi dans {2}.', d.bonnes, d.n, avant()))}</p>
         <div class="qz-ligne-btn"><button class="btn" data-qz="resultat">${esc(F('Voir mon résultat'))}</button></div></div></div>`
      : `<div class="panel qz-bloc qz-defi-b">${ban}<div class="qz-defi-tx"><h2 class="h2">${esc(F('Défi du jour'))}</h2>${pa ? `<p class="small" style="margin:4px 0 0">${esc(F('Question {0} sur {1}', Math.min(pa.rep.length + 1, N_Q), N_Q))}</p>` : ''}
         <div class="qz-ligne-btn"><button class="btn primary" data-qz="defi">${esc(F(pa ? 'Reprendre le défi' : 'Jouer le défi'))}</button><span class="small">${esc(me ? F('+1 point de grader dès 7 bonnes, +2 pour un sans-faute.') : F('Une partie par jour'))}</span></div></div></div>`;
    const ch = (k, v, l) => `<button class="chip${reglages[k] === v ? ' on' : ''}" data-qz="r" data-k="${k}" data-v="${v}" aria-pressed="${reglages[k] === v}">${esc(F(l))}</button>`;
    const entr = `<div class="panel qz-bloc"><h2 class="h2">${esc(F('M’entraîner'))}</h2>
      <div class="qz-rang"><span class="k">${esc(F('Sur'))}</span><div class="chips scroll">${THEMES().map(([v, l]) => ch('theme', v, l)).join('')}</div></div>
      <div class="qz-rang"><span class="k">Cartes</span><div class="chips scroll">${ch('cartes', 'toutes', 'Toutes')}${ch('cartes', 'set', 'Un set')}${ch('cartes', 'collection', 'Ma collection')}</div></div>
      ${reglages.cartes === 'set' ? (() => { const cur = setChoisi(); return `<div class="qz-rang"><span class="k">${esc(F('Set'))}</span><select class="qz-set" data-qz-set aria-label="${esc(F('Set'))}">${setsQuiz().map(i => `<option value="${esc(DB.sets[i].id)}"${i === cur ? ' selected' : ''}>${esc(setName(DB.sets[i]) + (DB.sets[i].date ? ' (' + DB.sets[i].date.slice(0, 4) + ')' : ''))}</option>`).join('')}</select></div>`; })() : ''}
      <div class="qz-ligne-btn"><button class="btn" data-qz="entrainement">${esc(F('Lancer'))}</button></div></div>`;
    chargerClassement();
    return `${entete(F('Quiz'))}<div class="pad qz-gc">${gameChips()}</div><div class="pad qz-corps">${defi}${blocNiveaux()}${entr}${blocClassement(true)}</div>${tabs('quiz')}`;
  }

  // Question caméo : tant qu'on n'a jamais zoomé, une pastille dit qu'on peut (12/12/2026 : « pareil sur le quiz la première fois »)
  const souris = () => !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);
  const pastilleZoom = q => q.t === 'cameo' && !load('loupeVue', false) ? `<span class="qz-ztip" aria-hidden="true">${esc(F(souris() ? 'Passe la souris sur la carte pour zoomer' : 'Reste appuyé pour zoomer'))}</span>` : '';
  function carteQ(c, q) {
    return `<div class="qz-carte${q.cache ? ' cache' : ''}">${cimg(c, { big: true, eager: true })}${q.cache ? `<span class="qz-bande" aria-hidden="true">?</span>` : ''}${pastilleZoom(q)}</div><span class="qz-loupe-ic" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg></span>`;
  }
  function vueQuestion() {
    const q = P.qs[P.i], rep = P.choisi !== -1, total = P.rep.reduce((s, r) => s + r.pts, 0);
    const etapes = P.qs.map((x, i) => `<i class="${i < P.rep.length ? (P.rep[i].ok ? 'ok' : 'ko') : i === P.i ? 'ici' : ''}"></i>`).join('');
    const titre = P.mode === 'defi' ? F('Défi du jour') : P.mode === 'niv' ? F('Niveau {0}', P.niv) : P.mode === 'sujet' ? titreSujet(P.sujet) : F('Entraînement');
    // La flèche ← de toutes les pages, et non une croix : on revient d'où l'on vient (30/12/2026)
    const fermer = `<button class="iconbtn" data-qz="quitter" data-back aria-label="${esc(F('Quitter la partie'))}">${icon('back')}</button>`;
    const derniere = rep ? P.rep[P.rep.length - 1] : null;
    let scene, reponses;
    if (q.t === 'cote') {
      scene = `<div class="qz-duo">${q.opts.map((o, k) => `<button class="qz-choix-carte${rep ? (o.ok ? ' bonne' : k === P.choisi ? ' fausse' : '') : k === P.sel ? ' sel' : ''}" data-qz="rep" data-k="${k}" aria-pressed="${k === P.sel}"${rep ? ' disabled' : ''}>${cimg(o.c, { big: true, eager: true })}<span class="qz-nom">${esc(o.l)}</span>${rep ? `<span class="qz-px">${esc(eurC(price(o.c)))}</span>` : ''}</button>`).join('')}</div>`;
      reponses = '';
    } else {
      scene = `<div class="qz-scene"><div class="qz-cadre${derniere ? (derniere.ok ? ' ok' : ' ko') : ''}">${q.t === 'anec' ? `<div class="qz-anec"><img src="${surSite('reactions-quiz/')}${anecImgQ()}.png" alt="" width="128" height="128"><b>${esc(F('Le savais-tu ?'))}</b></div>` : carteQ(q.cartes[0], q)}${derniere ? `<span class="qz-tampon" aria-hidden="true">${derniere.ok ? '✓' : '✗'}</span>` : ''}</div></div>`;
      reponses = `<div class="qz-reponses" role="group">${q.opts.map((o, k) => {
        const cls = rep ? (o.ok ? ' bonne' : k === P.choisi ? ' fausse' : '') : k === P.sel ? ' sel' : '';
        const marque = rep && o.ok ? '✓' : rep && k === P.choisi ? '✕' : 'ABCD'[k];
        return `<button class="qz-rep${cls}" data-qz="rep" data-k="${k}" aria-pressed="${k === P.sel}"${rep ? ' disabled' : ''}><span class="l" data-noi18n>${marque}</span><span class="t">${esc(o.l)}</span>${rep && o.ok && derniere.ok ? `<span class="pts">+${derniere.pts}</span>` : ''}</button>`;
      }).join('')}</div>`;
    }
    // 14/12/2026 (« la réponse et le commentaire devraient se poser sur la carte, sinon ça veut redescendre ») : le verdict,
    // la petite phrase et « Suivante » se posent sur la carte de la question, rien à faire défiler ; les liens vers la carte, son set,
    // son illustrateur restent dans « Tes réponses » en fin de partie (l'anecdote garde son explication sous les réponses)
    const suite = rep ? `<div class="qz-suite ${derniere.ok ? 'ok' : 'ko'}" role="status">${P.image ? `<img class="qz-reac" src="${surSite('reactions-quiz/')}${P.image}.png" alt="" width="128" height="128">` : ''}<p>${derniere.ok ? `<b class="gain">${esc(q.x > 1 ? F('Points doublés.') : F('Bonne réponse.'))}</b>` : `<b class="loss">${esc(F('Raté.'))}</b>`}${P.mot ? `<span class="qz-mot">${esc(P.mot)}</span>` : ''}</p><button class="btn primary" data-qz="suivante">${esc(P.i + 1 >= P.qs.length ? F('Voir mon score') : F('Suivante'))}</button></div>` : '';
    if (rep && q.t !== 'cote') scene = scene.slice(0, -'</div></div>'.length) + `<div class="qz-pose">${suite}</div></div></div>`;
    // 15/12/2026 (« d'un coup la mise en page a changé ») : sur ordinateur, le verdict est toujours sous les réponses,
    // quel que soit le type de question ; sur téléphone il reste posé sur la carte (demande du 14/12), sous les deux cartes pour la cote
    const apres = rep
      ? (q.t === 'cote' ? `<div class="qz-apres">${suite}</div>` : `<div class="qz-apres qz-ordi">${suite}</div>${q.t === 'anec' ? `<div class="qz-apres">${liens(q.cartes, q.t, q.dex, q.a, true)}</div>` : ''}`)
      : q.x > 1 ? `<div class="qz-valider"><span class="small">${esc(F('Question difficile : points doublés.'))}</span></div>` : '';
    return `<div class="top">${fermer}<h1 class="title">${esc(titre)}</h1><span class="qz-score">${esc(nb(total))}</span></div>
      <div class="pad qz-etapes" aria-label="${esc(F('Question {0} sur {1}', P.i + 1, P.qs.length))}">${etapes}</div>
      <div class="pad qz-q"><div class="qz-tete"><p class="qz-question">${esc(q.txt).replace(/ ([?:!])/g, '\u00a0$1')}</p></div>${scene}<div class="qz-bas">${reponses}${apres}</div></div>`;
  }

  // Fin de partie : une réaction et une phrase selon le nombre de bonnes réponses (sur 10).
  const FIN = [[10, ["chevre-couronne", "lion-en-feu"], ["Sans faute. Je n'ai rien à ajouter, à part : respect.", "10 sur 10. Tu as appris les cartes par cœur ou quoi ?", "Perfect. Envoie ton score, il faut que tout le monde voie ça."]], [8, ["chien-fier", "bouledogue-cool"], ["Gros score. Le perfect, c'est pour demain.", "Pas loin du sans-faute. Tu sens que ça chauffe ?", "Niveau expert validé. Ou presque."]], [6, ["capybara-stonks", "chat-cool"], ["Plus de bonnes que de ratées, on prend.", "Pas mal du tout. Encore un effort et tu fais peur.", "Solide. Ton classeur peut être fier de toi."]], [4, ["chat-tout-va-bien", "lama-blase"], ["Moitié-moitié. Le verre est à moitié plein, non ?", "Ça passe juste. Demain on vise plus haut.", "Pas ouf, pas nul. Le juste milieu."]], [2, ["chat-pleure-pouce", "panda-cache"], ["Aïe. On va dire que c'était un échauffement.", "Dur. Ressors tes classeurs et révise un peu.", "T'as de la chance que je ne puisse pas partager ton résultat pour faire rire tes potes."]], [0, ["raton-poubelle", "poisson-vide"], ["{0}, tu connais vraiment ?", "Bon. On efface tout et on recommence demain ?", "Même en répondant au hasard, tu faisais mieux."]]];
  function finDePartie(res) {
    const sur10 = Math.round(res.bonnes * 10 / Math.max(1, res.n));
    const [, imgs, L0] = FIN.find(f => sur10 >= f[0]), L = res.n === 10 ? L0 : L0.filter(m => !/^10 sur 10|demain/.test(m)); // 5 questions : ni « 10 sur 10 » ni « demain »
    let h = 0; for (const ch of res.jour + res.score + res.ms) h = (h * 31 + ch.charCodeAt(0)) >>> 0; // même phrase à chaque affichage
    return { img: imgs[h % imgs.length], mot: F(L[(h >>> 3) % L.length], GI.name), ton: sur10 >= 10 ? 'or' : sur10 >= 6 ? 'vert' : sur10 >= 4 ? 'gris' : 'rouge' };
  }
  function vueResultat(res, enDirect) {
    const grille = res.rep.map(ok => `<i class="${ok ? '' : 'ko'}"></i>`).join('');
    const recap = (res.recap || []).map(x => {
      const tps = `<span class="tps ${x.ok ? 'gain' : 'loss'}">${x.ok ? esc((x.ms / 1000).toFixed(1).replace('.', ',') + ' s') : esc(F('Raté'))}</span>`;
      if (x.t === 'anec' && ANEC[x.a]) return `<details class="qz-recap"><summary><span class="thumb qz-anec-mini"><img src="${surSite('reactions-quiz/')}${anecImg(x.a)}.png" alt="" width="40" height="40"></span><span class="q"><b>${esc(x.b)}</b>${esc(F(ANEC[x.a][0]))}</span>${tps}</summary>${liensAnec(x.a)}</details>`;
      const c = BYKEY.get(x.k[0]); if (!c) return '';
      const quoi = { set: 'Set', ill: 'Illustrateur', cote: 'Cote', annee: 'Année', cameo: 'Caméo', num: 'Numéro', promo: 'Occasion' }[x.t] || '';
      const autre = x.t === 'cote' && BYKEY.get(x.k[1]);
      const cs = x.k.map(k => BYKEY.get(k)).filter(Boolean);
      return `<details class="qz-recap"><summary><span class="thumb">${cimg(c)}</span><span class="q"><b>${esc(x.b)}</b>${esc(autre ? F('Plus chère que {0}', cardName(autre)) : F(quoi) + ' · ' + cardName(c))}</span><span class="tps ${x.ok ? 'gain' : 'loss'}">${x.ok ? esc((x.ms / 1000).toFixed(1).replace('.', ',') + ' s') : esc(F('Raté'))}</span></summary>${liens(cs, x.t, x.dex)}</details>`;
    }).join('');
    const recapBloc = recap ? `<div class="panel qz-bloc"><h2 class="h2">${esc(F('Tes réponses'))}</h2>${recap}</div>` : '';
    if (P && P.mode === 'niv' && P.res === res) return vueNiveauFini(res).replace('RECAP_ICI', () => recapBloc);
    const defi = !P || P.mode === 'defi', fdp = finDePartie(res);
    const sujet = P && P.mode === 'sujet' ? P.sujet : null, nom = defi ? F('Défi du jour') : sujet ? titreSujet(sujet) : F('Entraînement');
    chargerClassement();
    return `${entete(nom, `<button class="iconbtn" data-qz="sortir" data-back aria-label="Retour">${icon('back')}</button>`)}
      <div class="pad qz-corps">
        <div class="panel qz-bloc qz-res"><div class="qz-rc-st"><div class="aa-bg"></div><figure class="qz-rc ${fdp.ton}" aria-label="${esc(F('{0} sur {1}', res.bonnes, res.n))}"><div class="qz-rc-haut"><b>${esc(nom)}</b><span>${esc(res.bonnes + '/' + res.n)}</span></div><div class="qz-rc-art"><img src="${surSite('reactions-quiz/')}${fdp.img}.png" alt="" width="128" height="128"></div><figcaption>${esc(fdp.mot)}</figcaption><div class="qz-rc-bas"><span>${esc(GI.name)}</span><span>${esc(res.jour.split('-').reverse().slice(0, 2).join('/'))}</span></div></figure></div>
          <div class="qz-res-info">${sujet ? `<h2 class="qz-su">${esc(!P.reussi ? F('Niveau {0}', P.nivS) : P.nivS < NIV_S ? F('Niveau {0} validé', P.nivS) : F('Tu connais bien {0} !', nom)).replace(/ !/g, '\u00a0!')}</h2>` : `<div class="qz-tot"><b>${esc(nb(res.score))}</b><span class="small">${esc(F('points'))}</span><span class="small qz-tps">${esc((res.ms / 1000).toFixed(1).replace('.', ',') + ' s')} ${esc(F('par réponse'))}</span></div>`}
          <div class="qz-grille" aria-hidden="true">${grille}</div>
          ${sujet && !P.reussi ? `<p class="small qz-su-p">${esc(F('{0} bonnes réponses pour passer', Math.ceil(res.n * .8)))}</p>` : ''}
          ${defi && enDirect && P && P.res === res ? lignePoints(P.pts) : ''}
          <div class="qz-ligne-btn">${defi ? `<button class="btn primary" data-qz="partager">${esc(F('Partager mon score'))}</button><button class="btn" data-qz="accueil">${esc(F('M’entraîner'))}</button>` : `<button class="btn primary" data-qz="${sujet ? (P.suite ? 'sujetsuivant' : 'resujet') : 'entrainement'}">${esc(sujet && P.suite ? F('Suivant : {0}', P.suite.nom).replace(' :', '\u00a0:') : sujet && P.reussi && P.nivS < NIV_S ? F('Niveau {0}', P.nivS + 1) : F('Rejouer'))}</button><button class="btn" data-qz="accueil">${esc(F('Quiz'))}</button>`}</div></div></div>
        ${recapBloc}
        ${defi ? blocClassement(false) + `<p class="small" style="text-align:center;margin:0">${esc(F('Prochain défi dans {0}.', avant()))}</p>` : ''}
      </div>${tabs('quiz')}`;
  }

  function partager() {
    const d = defiDuJour(); if (!d) return;
    const j = d.jour.split('-').reverse().slice(0, 2).join('/');
    const txt = F('CallIt! Défi du jour {0}, {1}', GI.name, j) + '\n' + d.rep.map(ok => (ok ? '🟩' : '🟥')).join('') + '\n' + F('{0} points', nb(d.score));
    const url = lienLangue('https://callitcards.com/#/quiz');
    if (window.CallItEtape) CallItEtape('partage/quiz');
    if (navigator.share) navigator.share({ title: 'CallIt!', text: txt, url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(txt + '\n' + url).then(() => toast(F('Score copié')), () => toast(F('Copie impossible')));
  }

  const IMG_VUES = new Set(), RC_VUES = new Set();
  function draw() {
    let html;
    if (GAME === 'sport') html = `${entete(F('Quiz'))}${impasse(F('Le quiz se joue avec les cartes des jeux de l’appli.'), [['#/', 'Accueil']])}${tabs('quiz')}`;
    else if (enJeu() && (!P || P.jeu !== GAME)) { P = null; adresse('#/quiz'); html = vueAccueil(); } // page rechargée, ou jeu changé
    else if (!enJeu()) { if (parseHash().parts[1] === 'resultat' && defiDuJour()) { P = null; html = vueResultat(defiDuJour()); } else html = vueAccueil(); }
    else if (!P.fini) html = vueQuestion();
    else html = vueResultat(P.res, true);
    const joue = enJeu() && P && !P.fini;
    app.innerHTML = html;
    document.title = tr('Quiz') + ' · CallIt!';
    // 15/12/2026 (« l'animation du capybara est arrivée plusieurs fois ») : la carte de fin n'entre qu'une fois
    const rc = app.querySelector('.qz-rc');
    if (rc) { const k = rc.textContent + (rc.querySelector('img') || {}).src; if (RC_VUES.has(k)) rc.classList.add('deja'); else RC_VUES.add(k); }
    if (joue && P.choisi === -1 && !P.t0) { lancerChrono(); P.vu = performance.now(); }
    geste();
    const zc = app.querySelector('.qz-carte');
    // image déjà vue (redessin après un toucher) : montrée tout de suite ; sinon fondu à l'arrivée, pas d'éclair blanc
    app.querySelectorAll('.qz-scene .qz-carte img').forEach(im => {
      const vu = () => { im.classList.add('qz-vu'); IMG_VUES.add(im.src); };
      if (IMG_VUES.has(im.src) || (im.complete && im.naturalWidth)) im.classList.add('qz-vu'), IMG_VUES.add(im.src);
      else { im.addEventListener('load', vu, { once: true }); im.addEventListener('error', vu, { once: true }); }
    });
    if (zc && joue && P.qs[P.i].t !== 'anec') loupe(zc, !!P.qs[P.i].cache);
    // Nébuleuse de la question aux couleurs de la carte (13/12/2026) : teintes lues une fois par carte (image passée par
    // /api/image, même origine, sinon la lecture des pixels est refusée), fond CSS teinté, pas de WebGL
    const sc = app.querySelector('.qz-q .qz-scene');
    if (sc && joue) {
      const q = P.qs[P.i], c = q.cartes && q.cartes[0];
      // on part des couleurs de la question d'avant, puis fondu vers celles de la carte (propriétés --qh déclarées dans quiz.css)
      poseTeintes(sc, QH, false);
      if (c) teintesDe(c).then(h => { const s2 = app.querySelector('.qz-q .qz-scene'); if (h && s2 && P && !P.fini && P.qs[P.i] === q) requestAnimationFrame(() => poseTeintes(s2, h, true)); });
    }
    // Fin de partie : petite nébuleuse derrière la carte de résultat, aux couleurs de la réaction
    const st = app.querySelector('.qz-rc-st:not([data-neb])');
    if (st && window.CallItAttente && CallItAttente.nebuleuse) {
      st.dataset.neb = '1'; const im = st.querySelector('.qz-rc-art img');
      try { CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), im ? im.src : null, () => st.isConnected, true); } catch (e) {}
    }
  }

  // Loupe : appui maintenu sur la carte puis glisser (doigt), ou survol (souris).
  // Sur une carte au bas caché, la loupe ne descend jamais sur la bande.
  let LP = null;
  function cacherLoupe() { if (LP) LP.style.display = 'none'; }
  function loupe(el, cache) {
    const img = el.querySelector('img'); if (!img) return;
    const Z = 2.6;
    const montrer = (cx, cy, doigt) => {
      const r = el.getBoundingClientRect();
      const D = Math.round(Math.min(150, r.width * .64)), R = D / 2, W = r.width * Z, H = r.height * Z;
      let x = Math.max(0, Math.min(1, (cx - r.left) / r.width)), y = Math.max(0, Math.min(1, (cy - r.top) / r.height));
      if (cache) y = Math.min(y, .865 - R / H); // bande = 13,5 % du bas (quiz.css)
      if (!load('loupeVue', false)) save('loupeVue', true);
      document.querySelectorAll('.qz-ztip').forEach(t => t.remove());
      if (!LP) { LP = document.createElement('div'); LP.className = 'qz-loupe'; LP.setAttribute('aria-hidden', 'true'); document.body.appendChild(LP); }
      let left = cx - R, top = doigt ? cy - D - 28 : cy - R;
      if (top < 6) top = cy + 28;
      left = Math.max(6, Math.min(innerWidth - D - 6, left));
      Object.assign(LP.style, { display: 'block', width: D + 'px', height: D + 'px', left: left + 'px', top: top + 'px',
        backgroundImage: `url("${img.currentSrc || img.src}")`, backgroundSize: `${W}px ${H}px`, backgroundPosition: `${R - x * W}px ${R - y * H}px` });
    };
    el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') montrer(e.clientX, e.clientY, false); });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') cacherLoupe(); });
    // Doigt : un glissé rapide fait défiler la page ; un appui maintenu ouvre la loupe.
    let attente = 0, actif = false, t0 = null;
    el.addEventListener('touchstart', e => {
      if (e.touches.length > 1) return;
      const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY }; actif = false;
      clearTimeout(attente);
      attente = setTimeout(() => { actif = true; montrer(t0.x, t0.y, true); }, 160);
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      const t = e.touches[0];
      if (actif) { e.preventDefault(); montrer(t.clientX, t.clientY, true); }
      else if (t0 && Math.hypot(t.clientX - t0.x, t.clientY - t0.y) > 8) clearTimeout(attente);
      else t0 = { x: t.clientX, y: t.clientY };
    }, { passive: false });
    const fin = () => { clearTimeout(attente); actif = false; cacherLoupe(); };
    el.addEventListener('touchend', fin); el.addEventListener('touchcancel', fin);
    el.addEventListener('contextmenu', e => e.preventDefault());
    // Bouton loupe : appuyer dessus montre la loupe au milieu de la carte, glisser la promène.
    const ic = el.parentElement && el.parentElement.querySelector('.qz-loupe-ic');
    if (ic) {
      let s = null;
      const bouger = e => { const r = el.getBoundingClientRect();
        montrer(Math.max(r.left, Math.min(r.right, s.px + (e.clientX - s.x) * 2)), Math.max(r.top, Math.min(r.bottom, s.py + (e.clientY - s.y) * 2)), false); };
      ic.addEventListener('pointerdown', e => { e.preventDefault(); try { ic.setPointerCapture(e.pointerId); } catch (_) {}
        const r = el.getBoundingClientRect(); s = { x: e.clientX, y: e.clientY, px: r.left + r.width / 2, py: r.top + r.height * .42 }; bouger(e); });
      ic.addEventListener('pointermove', e => { if (s) bouger(e); });
      const stop = () => { s = null; cacherLoupe(); };
      ic.addEventListener('pointerup', stop); ic.addEventListener('pointercancel', stop);
      ic.addEventListener('contextmenu', e => e.preventDefault());
    }
  }
  window.addEventListener('hashchange', cacherLoupe);
  document.addEventListener('change', e => { const sel = e.target.closest && e.target.closest('[data-qz-set]'); if (!sel || !ici()) return; reglages.set = sel.value; save('quizEntrainement', reglages); });
  window.addEventListener('scroll', () => { if (LP && LP.style.display === 'block' && !matchMedia('(pointer: fine)').matches) cacherLoupe(); }, { passive: true });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-qz]'); if (!b || !ici()) return;
    e.preventDefault();
    const a = b.dataset.qz;
    if (a === 'defi') demarrer('defi');
    else if (a === 'entrainement') demarrer('entrainement');
    else if (a === 'resujet' && P && P.sujet) demarrer('sujet', P.sujet);
    else if (a === 'sujetsuivant' && P && P.suite) demarrer('sujet', { type: P.suite.type, id: String(P.suite.id) });
    else if (a === 'niv') { const n = +b.dataset.n; if (n >= 1 && n <= 5 && ouvert(niveaux().etoiles, n)) { nivChoisi = n; demarrer('niv', n); } }
    else if (a === 'nivsel') { nivChoisi = +b.dataset.n; draw(); }
    else if (a === 'rep') choisir(+b.dataset.k);
    else if (a === 'suivante') suivante();
    // Rien à perdre (aucune réponse, ou défi gardé) : on sort tout de suite, sans question
    else if (a === 'quitter') { if (!P || P.mode === 'defi' || !P.rep.length) sortir(); else ask(F('Quitter la partie ?'), F('Quitter'), sortir); }
    else if (a === 'sortir') sortir();
    else if (a === 'accueil') versPageQuiz();
    else if (a === 'resultat') location.hash = '#/quiz/resultat';
    else if (a === 'partager') partager();
    else if (a === 'compte') demandeCompte({ cm: 'connecter', pour: F('Pour entrer au classement.'), retour: '#/quiz' });
    else if (a === 'r') { reglages[b.dataset.k] = b.dataset.v; save('quizEntrainement', reglages); draw(); }
  });
  // Clavier sur ordinateur : 1-4 ou A-D pour répondre, Entrée pour la suite
  document.addEventListener('keydown', e => {
    if (!enJeu() || !P || P.fini || e.target.closest('input,textarea')) return;
    const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (P.choisi === -1 && k >= 0 && k < P.qs[P.i].opts.length) { e.preventDefault(); P.vu = 0; choisir(k); }
    else if (e.key === 'Enter') { e.preventDefault(); if (P.choisi !== -1) suivante(); else if (P.sel >= 0) repondre(P.sel); }
  });
  // Partir voir une carte, un illustrateur ou un set ne perd pas la partie : « Retour » la retrouve
  window.addEventListener('callit:jeu', () => { POOL = null; CL = null; clCharge = ''; });

  ecran(function () {
    if (DB && S.face && ici()) { draw(); return true; }
  });
  /* Pour l'accueil (accueil-portes.js) : la première question du défi, y répondre, lancer un quiz sur un sujet */
  const versQuiz = f => { if (ici()) { f(false); return; } P = null; window.addEventListener('hashchange', () => setTimeout(f, 0, true), { once: true }); location.hash = '#/quiz'; };
  let Q1 = null; // { id, cartes }
  function question() {
    const id = [GAME, jourUTC(), CARDS.length, typeof userCur === 'function' ? userCur() : ''].join('|');
    if (!Q1 || Q1.id !== id) { const q = tirer('defi|' + jourUTC() + '|' + GAME, 'tout', null, false)[0]; Q1 = { id, cartes: q && q.t === 'cote' ? q.opts.map(o => o.c) : null }; }
    return Q1.cartes;
  }
  // Toucher une carte de l'accueil ouvre le défi sans répondre (28/12/2026 : un toucher pour regarder validait une réponse).
  // La question a pu être lue sur l'accueil : sa réponse compte 3 s au moins, sinon elle avantagerait au classement en cas d'égalité
  // Les deux noms, eux, répondent (02/01/2027), si c'est bien la question affichée
  const ouvrirDefi = cle => versQuiz(dehors => demarrer('defi', null, () => {
    P.vue = true; const k = P.i || P.rep.length ? -1 : P.qs[0].opts.findIndex(o => o.c && o.c.key === cle); if (k >= 0) { P.sel = k; repondre(k); }
  }, dehors));
  window.CallItQuiz = { question, fait: () => !!defiDuJour() || load('quizVu', '') === GAME + jourUTC(), ouvrir: ouvrirDefi, series: () => setsQuiz().slice(0, 60), questionsSujet, sujetDe, niveau: (type, id) => Math.min(NIV_S, reussis(type, id) + 1), premiere, etat: () => JSON.stringify(sujets()) + tours, sujet: (type, id, jeton, rep) => versQuiz(dehors => demarrer('sujet', { type, id: String(id), jeton, rep }, null, dehors)) };
  if (DB && S.face && ici()) render();
})();
