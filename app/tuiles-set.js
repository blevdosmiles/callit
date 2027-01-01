/* CallIt! · Recherche, « Par collection » : une collection = son illustration en grand, son logo, son nom, son prix et sa boîte (01/01/2027). */
'use strict';

/* ---------- L'illustration de chaque collection ---------- */
// Pokémon : la carte choisie pour chaque collection, regardée une par une le 01/01/2027, pour que l'image ne change pas avec les prix.
// « numéro » ou « numéro zoom haut [décalage] » quand le cadrage habituel (tuileCadre) laisse voir un texte. Une collection absente d'ici prend
// sa plus belle carte toute seule (tuileRang) : l'ajouter seulement si son cadrage ne va pas.
const TUILE_ART = { en: {
  base1: '4', base2: '11', basep: '24', base3: '5', base4: '4', base5: '4', gym1: '14', gym2: '2', neo1: '9', neo2: '13', si1: '1', neo3: '65', neo4: '107',
  lc: '3', ecard1: '13 1.38 .14 .03', bog: '1', ecard2: '149 1.38 .14 .03', ecard3: '146 1.3 .136', ex1: '101', ex2: '5', np: '35', ex3: '100', ex4: '94',
  ex5: '96', 'ex5.5': '4', 'tk-ex-latia': '4', 'tk-ex-latio': '2', ex6: '105', pop1: '3', ex7: '107', ex8: '107', ex9: '93', pop2: '4', ex10: '113', exu: '!',
  ex11: '113', ex12: '91', 'tk-ex-m': '6', 'tk-ex-p': '6', pop3: '1', ex13: '104', pop4: '17', ex14: '99', ex15: '101', ex16: '102', pop5: '16', dp1: '120',
  dpp: 'DP45', dp2: '122', pop6: '6', 'tk-dp-l': '3', 'tk-dp-m': '4', dp3: '15', dp4: '105', pop7: '7', dp5: '99', dp6: '144', pop8: '2', dp7: '103', pl1: '124',
  pop9: '1', pl2: '111', pl3: '143', pl4: '97', ru1: '7', hgss1: '4', hgssp: 'HGSS02', 'tk-hs-g': '30', 'tk-hs-r': '16', hgss2: '85', hgss3: '86', hgss4: '94',
  col1: 'SL7', bw1: '113', bwp: 'BW98', '2011bw': '9', bw2: '97', 'tk-bw-e': '30', 'tk-bw-z': '17', bw3: '98', bw4: '95', bw5: '106', '2012bw': '10', bw6: '120',
  dv1: '21', bw7: '146', bw8: '134', bw9: '112', bw10: '100', xyp: 'XY150a', '2013bw': '9', bw11: 'RC22', xy0: '26', xy1: '142', 'tk-xy-n': '20', 'tk-xy-sy': '15',
  xy2: '100', '2014xy': '5', xy3: '107', 'tk-xy-b': '12', 'tk-xy-w': '11', xy4: '114', xy5: '150', dc1: '6', 'tk-xy-latia': '30', 'tk-xy-latio': '30', xy6: '104',
  xy7: '94', xy8: '157', '2015xy': '5', xy9: '117', g1: 'RC28', 'tk-xy-p': '13 1.3 .145', 'tk-xy-su': '4', xy10: '119', xy11: '111', '2016xy': '6',
  xy12: '11 1.3 .135', sm1: '147 1.16 .155', smp: 'SM191 1.2 .168', 'tk-sm-l': '16', 'tk-sm-r': '14', sm2: '140 1.16 .15', '2017sm': '5', sm3: '142',
  'sm3.5': '40 1.4 .115', sm4: '110 1.16 .15', sm5: '151', sm6: '122 1.2 .142 .04', '2018sm-fr': '10', sm7: '164', 'sm7.5': '70 1.16 .155', '2018sm': '2',
  sm8: '207 1.24 .14', sm9: '170', det1: '5 1.38 .145', sm10: '201', sm11: '226', sm115: '9 1.2 .15', sma: 'SV49 1.16 .15', '2019sm': '6', '2019sm-fr': '30',
  sm12: '221', swshp: 'SWSH177', swsh1: '142 1.2 .165', swsh2: '189', swsh3: '20 1.2 .165', fut2020: '1 1.38 .118 -.05', 'swsh3.5': '23 1.2 .165', swsh4: '138',
  '2021swsh': '25', 'swsh4.5': '72', 'swsh4.5sv': 'SV107 1.2 .165', swsh5: '148', swsh6: '177', swsh7: '192', cel25: '8 1.22 .14', cel25cc: 'CC002 1.32 .15',
  swsh8: '245', swsh9: '154', swsh9tg: 'TG16', swsh10: '172', swsh10tg: 'TG13', 'swsh10.5': '072', '2022swsh': '7', swsh11: '186', swsh11tg: 'TG16', swsh12: '185',
  swsh12tg: 'TG13', 'swsh12.5': '149', 'swsh12.5gg': 'GG44', sv01: '245 1.18 .158', sve: '010 1.14 .32', svp: '085 1.08 .24', sv02: '203', '2023sv': '6',
  sv03: '223 1.26 .165', 'sv03.5': '199 1.2 .163', mfb: '17', sv04: '199', 'sv04.5': '232 1.14 .105', sv05: '177', sv06: '214 1.2 .178', 'sv06.5': '078 1.18 .158',
  sv07: '148', sv08: '238 1.3 .16', '2024sv': '1 1.36 .118', 'sv08.5': '161 1.2 .178', sv09: '184', sv10: '231', 'sv10.5b': '166', 'sv10.5w': '166',
  mee: '013 1.14 .3', me01: '179', mep: '028', me02: '125', 'me02.5': '276', me03: '121', me04: '116 1.16 .15', me05: '116', '30th': '152',
  '30th-c': '029 1.3 .136', me06: '138', '2026me': '1',
}, ja: {
  PMCG1: '053', PMCG2: '003', PMCG3: '003', PMCG4: '053 1.34 .178', PMCG5: '053 1.34 .178', PMCG6: '053 1.34 .178', neo1: '053', neo2: '040', neo3: '021',
  neo4: '053', VS1: '053', web1: '003', E1: '087', E2: '053', E3: '053', E4: '053', E5: '053', ADV1: '026', PCG1: '053', PCG2: '053', PCG3: '053', PCG4: '053',
  PCG5: '053', PCG6: '053', PCG7: '003', PCG8: '053', PCG9: '053', BW8a: '053', CP1: '006', CP2: '019', SM1M: '066', SM1S: '061', SM2K: '024', SM2L: '055',
  SM3H: '052', SM3N: '057', SM4A: '055', SM4S: '055', SM5M: '070', SM5S: '070', SM6: '100', SM6a: '059', SM6b: '073', SM7: '104', SM7a: '065', SM7b: '056',
  SM8: '072', SM8a: '058', SM8b: '209', SM9: '105', SM9a: '059', SM9b: '061', SM10: '107', SM10a: '057', SM10b: '060', SM11: '098', SM11a: '070', SM11b: '063',
  SM12: '104', SM12a: '182', SC2D: '053 1.38 .15', SC2a: '053 1.38 .15', SC2b: '053 1.38 .15', CSMPiC: '003', SV3s: '053', SVDs: '053', SV4s: '003 1.36 .125',
  SV5s: '053', CBB1C: '0709', CBB2C: '0615', CBB3C: '0407', CBB4C: '0107', CBB5C: '0107', CBB6C: '1907', CBB7C: '0307', 'CoroCoro-P': 'no-001-bulbasaur-snap',
  MP: 'eevee', 'P-P': '014', 'J-P': '002', 'ADV-P': '011', PLAY: '007', 'T-P': '018', 'PCG-P': '053', 'DP-P': '102', PPP: '007', 'DPt-P': '016', 'L-P': 'No. 501',
  'BW-P': '229 1.2 .185', 'XY-P': '276', 'SM-P': '289 1.14 .22', 'S8a-P': '001 1.36 .165', CSM1cC: '183', CSM1aC: '190', CSM1bC: '181', 'CSM1.5C': '069',
  CSM2aC: '175', CSM2cC: '165', CSM2bC: '163', 'CSM2.5C': '082', 'CSM2.1C': '047 1.16 .165', CS1bC: '174', CS1aC: '192', 'CS1.5C': '085', CS2bC: '132',
  CS2aC: '133', 'CS2.5C': '072', CS3aC: '143 1.2 .165', CS3bC: '133 1.2 .165', 'CS3.5C': '077', CSFC: '018', CS4aC: '152 1.2 .165', CS4bC: '146 1.2 .165',
  'CS4.1C': '016', 'CS4.5C': '069', CS5aC: '157', CS5bC: '156', 'CS5.1C': '004 1.24 .165', 'CS5.5C': '080', 'CS6.1C': '023 1.2 .165', CS6bC: '157 1.18 .16',
  CS6aC: '154', 'CS6.5C': '087', '151C': '172', CSV1C: '162', CSV2C: '155 1.16 .155', CSV3C: '155 1.2 .178', CSV4C: '130', CSV5C: '155 1.28 .178',
  CSV6C: '152 1.2 .165', CSV7C: '242 1.2 .178', CSV8C: '255', CSV9C: '245 1.34 .17', 'CSV9.5C': '234 1.2 .182', CSV10C: '268', 'CSV10.5C': '173', 'CSV10.6C': '173',
} };
// Collections vendues dans les mêmes boosters qu'une autre : son logo et sa boîte
const tuileMere = id => id === '30th-c' ? '30th' : /^(cel25cc|swsh[\d.]+(sv|tg|gg))$/.test(id) ? id.slice(0, -2) : id;
// Boîtes de trois quarts (boites34/<set>.webp), dessinées par outils/boites_trois_quarts.py : la liste suit le dossier
const TUILE_BOITES = new Set('30th base1 base2 base3 base4 base5 bw1 bw10 bw11 bw2 bw3 bw4 bw5 bw6 bw7 bw8 bw9 cel25 col1 det1 dp1 dp2 dp3 dp4 dp5 dp6 dp7 ecard1 ecard3 ex1 ex10 ex11 ex12 ex13 ex14 ex15 ex16 ex2 ex3 ex4 ex5 ex6 ex7 ex8 ex9 g1 gym1 gym2 hgss2 hgss3 hgss4 lc me01 me02 me02.5 me03 me04 me05 me06 mfb neo1 neo2 neo4 pl1 pl2 pl3 pl4 si1 sm1 sm10 sm11 sm115 sm12 sm2 sm3 sm3.5 sm4 sm5 sm6 sm7 sm7.5 sm8 sm9 sv01 sv02 sv03 sv03.5 sv04 sv04.5 sv05 sv06 sv06.5 sv07 sv08 sv08.5 sv09 sv10 sv10.5b sv10.5w swsh1 swsh10 swsh10.5 swsh11 swsh12 swsh12.5 swsh2 swsh3 swsh3.5 swsh4 swsh4.5 swsh5 swsh6 swsh7 swsh8 swsh9 xy10 xy11 xy12 xy2 xy3 xy4 xy5 xy6 xy7 xy8 xy9'.split(' '));

// Rang d'une carte pour illustrer sa collection : d'abord les illustrations pleine carte, puis la plus chère ; les cartes dorées ou arc-en-ciel en dernier
const TUILE_RARETE = new Map();
function tuileRang(c, p) {
  if (!PKM) return p;
  const a = (TUILE_ART[c.set.reg] || {})[c.set.id]; if (a && a.split(' ')[0] === c.num) return Infinity;
  let r = TUILE_RARETE.get(c.r);
  if (r == null) { const n = rar(c); TUILE_RARETE.set(c.r, r = AR_SIR.has(n) ? 1e7 : /Hyper|Secret|gold|Mega/i.test(n) ? 0 : 1e5); }
  return r + p;
}
/* Le cadrage : [zoom, haut de la fenêtre (en part de la hauteur de la carte), décalage vers la droite], entre le nom et la première attaque, sans la bordure */
// Autres jeux : sous le coût et le nom, au-dessus du mot « SAMPLE » des images officielles (One Piece, Digimon)
const TUILE_JEUX = { mtg: [1.18, .125], ygo: [1.38, .205], op: [1.4, .095, .03], dg: [1.5, .118, .05], gun: [1.3, .15], fab: [1.24, .14], rb: [1.32, .14, .05], lor: [1.14, .12] };
function tuileCadre(c) {
  if (!PKM) return TUILE_JEUX[GAME] || [1.14, .12];
  const st = c.set, a = ((TUILE_ART[st.reg] || {})[st.id] || '').split(' '); if (a[0] === c.num && a[1]) return a.slice(1).map(Number);
  const r = rar(c), n = cardName(c, 'en') || '', d = st.date || '9', en = st.reg === 'en';
  if (!en && /^(E\d|web1|VS1|[TPJ]-P)$/.test(st.id)) return [1.38, .15, .03]; // cadre arrondi à gauche
  if (en ? d < '2003-07' : d < '2003-01') return [1.32, .15]; // cadre épais, pastille d'évolution posée dessus
  if (d < '2007-05') return [1.28, .112]; // une ligne grise sous le dessin
  if (!/llustration|Ultra|Hyper|Secret|Mega|Black White|Full Art|Triple|Character|Shiny|V$|VMAX|VSTAR/i.test(r)) return [1.26, .125]; // dessin dans son cadre
  if (/&.*GX/.test(n)) return [1.2, .158]; // bandeau « Escouade »
  if (!en) return [1.14, .142];
  if (/^swsh/.test(st.id)) return [1.18, .135]; // traits noirs dans le coin des cartes V
  return /m[ée]ga|^M /i.test(n) ? [1.16, .145] : [1.08, .108];
}
function tuileStyle(c) {
  const [z, y, x = 0] = tuileCadre(c), pc = v => +(v * 100).toFixed(2) + '%', h = GAME === 'ygo' ? 86 / 59 : 88 / 63;
  return `--z:${pc(z)};--y:${pc(-y * h * z)};--x:${pc(-(z - 1) / 2 - x * z)}`;
}

/* ---------- Une collection ---------- */
// L'image anglaise d'abord, quelle que soit la langue : seul le dessin se voit, et c'est sur elle que chaque cadrage a été réglé
function tuileSet(st, i, t, nom, compte) {
  const ix = setIndex(i), mere = PKM && st.reg === 'en' ? tuileMere(st.id) : st.id, logo = setLogoImg(mere === st.id ? st : { ...st, id: mere });
  const prix = compte ? compte(i) : ix && ix.full.n >= 3 ? F('{0} le set', eur(ix.full.v)) + (ix.full.ch == null ? '' : ' ' + pct(ix.full.ch)) : F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n);
  return `<a class="set-t" href="${compte ? '#/set/' + i : '#/recherche?set=' + i}"><span class="set-il"${t.il ? ` style="${tuileStyle(t.il)}"` : ''}>${t.il ? imgNue(t.il, undefined, 'high', 'en') : ''}</span>
    <span class="set-bas"><span class="set-nom">${logo ? `<span class="seal-sect-logo">${logo}</span>` : ''}<b>${esc(nom)}</b><span>${prix}</span></span>${PKM && st.reg === 'en' && TUILE_BOITES.has(mere) ? `<img class="set-boite" src="${surSite('boites34/' + mere + '.webp')}" alt="" loading="lazy" decoding="async">` : ''}</span></a>`;
}
