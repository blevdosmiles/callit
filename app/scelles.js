/* CallIt! · Produits scellés : catalogue, cotes, ma liste. */
'use strict';

/* ---------- Produits scellés (catalogue et cotes Cardmarket, data/sealed.json mis à jour chaque lundi) ---------- */
let SEALED = null, sealedLoading = null;
let sealedCol = cleanList(load('sealed', []), 'sealed'); // [{id, pid, lang, qty, paid, cur, date, note}]
const saveSealed = () => { save('sealed', sealedCol); syncSoon(); };
// Tous les produits scellés de la base sont Pokémon : ils ne comptent que dans cette collection
// (avant le 24/12/2026, une collection One Piece sans aucune carte valait le prix des scellés Pokémon)
const mesScelles = () => (PKM ? sealedCol : []);
const CAT_FR = { 'Pokémon Booster': 'Boosters', 'Pokémon Display': 'Displays', 'Pokémon Elite Trainer Boxes': 'ETB', 'Pokémon Box Set': 'Coffrets', 'Pokémon Tins': 'Tins', 'Pokémon Blisters': 'Blisters', 'Pokémon Theme Decks': 'Decks', 'Pokémon Trainer Kits': 'Kits dresseur', 'Pokémon Lot': 'Lots', 'PCG Set': 'Sets complets' };
const SEAL_ASIA = /\b(japanese|jp|chinese|korean|thai|indonesian|simplified|traditional)\b|^(cs|csv|cbb)\d|^cs[a-z\d.]*c\b|^gem pack\b/i;
/* Coffrets et boîtes vendus avec une figurine (25/12/2026). Cardmarket les range dans les coffrets, sous un nom anglais qui ne le dit
   pas toujours : ces sept-là sont des « Figure Collection » chez l'éditeur (catalogue anglais relu le 25/12/2026). */
const SEAL_FIG_IDS = new Set([296837, 311201, 311202, 361535, 393967, 393987, 899777]), estFigurine = (id, name) => SEAL_FIG_IDS.has(id) || /\bfigures?\b/i.test(name);
const MOT_FIG = /^(figur\w*|statuin\w*|statuett\w*)$/; // le mot tapé, dans les cinq langues
const pageScelles = (h = location.hash) => /^#\/(recherche\?(.*&)?t=scelles|scelle\/)/.test(h);
const scellesPrets = () => !!(SEALED && BOITES);
function loadSealed() {
  if (window.CallItScellesHaut) CallItScellesHaut.charge(); // le bloc du haut arrive avec les produits, pas après
  if (SEALED || sealedLoading) return sealedLoading;
  sealedLoading = Promise.all([fetch('data/sealed.json').then(r => r.json()), loadPricesPlus()]).then(([j, pp]) => {
    const items = j.items.map(([id, name, ci, added, low, trend, , , jp]) => {
      if (pp && pp.has(id)) { low = pp.get(id, 'low') || null; trend = pp.get(id, 'trend') || null; } // prix du jour
      const cat = j.cats[ci]; const asia = !!jp || SEAL_ASIA.test(name) || !!(window.CallItSet && CallItSet.asie(name)); // vendu seulement en Asie : marqué par outils/scelles_asie.py, ou son nom ou son set le dit
      return { id, name, cat, catFr: CAT_FR[cat] || cat.replace(/^Pokémon /, ''), added, low, trend, asia, fig: !!(low || trend) && estFigurine(id, name), // ni prix ni photo (deux fiches vides de Cardmarket) : pas dans la rubrique
        hay: norm(name + ' ' + (CAT_FR[cat] || '')) };
    });
    // vente : ce qu'on propose. Jamais un booster à l'unité (25/12/2026 : on peut le peser avant de le vendre) ; items les garde pour ceux qui en possèdent
    SEALED = { generated: (pp && pp.guide) || j.generated, items, vente: items.filter(x => x.catFr !== 'Boosters'), byId: new Map(items.map(x => [x.id, x])) }; if (pageScelles() ? BOITES : !/^#\/(recherche|live)\b/.test(location.hash)) render(); // avec leurs photos (sinon loadBoites le fera) ; préparés d'avance sur l'écran des cartes ou dans le Live : rien à redessiner
  }).catch(() => { sealedLoading = null; toast('Impossible de charger les produits scellés'); });
  return sealedLoading;
}
const sCote = x => (x.trend > COTE.ARTEFACT ? x.trend : null), sPrice = x => sCote(x) || x.low || null; // 0,02 : tendance que Cardmarket affiche quand il n'en calcule pas
// L'édition Pokémon Center et la boîte classique se ressemblent (« c'est quoi la dif de pokemon center et l'autre ? ») : depuis Écarlate et Violet
// (2023), 11 boosters et 2 cartes promo contre 9 et 1 (pokemon.com) ; avant, ce qu'elle a de plus change d'une boîte à l'autre
const sealPlus = x => (x.cat !== 'Pokémon Elite Trainer Boxes' || !/pok[eé]mon center/i.test(x.name) ? '' : tr(x.added >= '2023' ? 'Édition Pokémon Center : 11 boosters au lieu de 9, et 2 cartes promo au lieu d’une.' : 'Édition Pokémon Center : vendue seulement par la boutique officielle.'));
const SEAL_CHINE = /\b(simplified|s-ch|dream painting|charizard collector.s figure box)\b|^(cs|cbb|cm|151)[a-z\d.]*c\b/i; // vendus seulement en chinois simplifié : « Japonais » était choisi d'office
const sealedLangs = x => LANGS.map(l => l[0]).filter(l => x.asia ? (SEAL_CHINE.test(x.name) ? l === 'zh-cn' : ASIA.has(l)) : !ASIA.has(l) && l !== 'es-mx' && l !== 'pt-br' && LANG[l]);
// La langue que dit le nom d'un produit asiatique ; sans rien, c'est du japonais, la première de la liste
const sealedLangDite = x => (!x.asia ? '' : /\bkorean\b/i.test(x.name) ? 'ko' : /\btraditional\b/i.test(x.name) ? 'zh-tw' : /\b(chinese|simplified|ch)\b/i.test(x.name) || SEAL_CHINE.test(x.name) ? 'zh-cn' : /\bthai\b|\bID\/TH\b/i.test(x.name) ? 'th' : /\bindonesian\b/i.test(x.name) ? 'id' : '');
// Petits dessins par type de produit (quand on n'a pas le logo de l'extension)
const SEAL_SVG = {
  Boosters: '<path d="M6 6.5V2.8l1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1L12 3.9l1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1L18 2.8v3.7"/><path d="M6 6.5v14.7l1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1V6.5"/><path d="M6 6.5h12"/><path d="M12 9.3l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z"/>',
  Displays: '<path d="M3.5 11L6 3.5h12l2.5 7.5"/><path d="M3 11h18v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M7 11V7.2h2.6V11"/><path d="M10.7 11V6.6h2.6V11"/><path d="M14.4 11V7.2H17V11"/><path d="M9 15.8h6"/>',
  ETB: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M10 9v4h4V9"/>',
  Coffrets: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M9 6v14"/>',
  Tins: '<rect x="4" y="6" width="16" height="13" rx="3"/><path d="M4 10h16M9 3h6"/>',
  Blisters: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M10.3 5.7h3.4"/><rect x="7.5" y="8.5" width="9" height="10.3" rx="1.5"/><path d="M10 11h4v5.3h-4z"/>',
  Decks: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M4 7v11M20 7v11"/>',
};
const SEAL_ICON = (cat, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SEAL_SVG[cat] || SEAL_SVG.Coffrets}</svg>`;
// Logo de l'extension (images libres de TCGdex) : on reconnaît le nom de l'extension dans le nom du produit
let SEAL_SETS = null;
function sealSet(x) {
  if (x.set !== undefined) return x.set;
  if (!DB || !DB.sets || !PKM) return null;
  if (x.asia) return window.CallItSet ? (x.set = CallItSet.setAsie(x)) : null; // jamais le set international du même nom (« Black Bolt JP ») ; cartes-set.js pas encore arrivé : à redemander
  if (!SEAL_SETS) SEAL_SETS = DB.sets.filter(st => st.reg === 'en' && !st.x && st.name && st.name.en && st.name.en.length > 3 && !/promo/i.test(st.name.en))
    .map(st => [st.name.en.toLowerCase(), st]).sort((a, b) => b[0].length - a[0].length);
  const nm0 = ' ' + x.name.toLowerCase().replace(/[’']/g, "'") + ' ';
  // « EX Crystal Guardians Booster », « Pokémon Evolving Skies ETB » : le préfixe n'est pas dans le nom de l'extension
  const find = nm => SEAL_SETS.find(([n]) => { const i = nm.indexOf(n); return i === 1 && !/[a-z0-9]/.test(nm[i + n.length]); });
  const m = find(nm0) || find(nm0.replace(/^ (ex|pokémon tcg|pokémon|pokemon) /, ' '));
  return (x.set = m ? m[1] : null);
}
// Nom affiché d'un produit scellé (17/12/2026, test avec 6 profils : « Phantasmal Flames Booster Box » en plein écran français).
// Le nom de l'extension passe dans la langue de l'appli ; en français, le type prend le mot des collectionneurs et passe devant :
// « Display Flammes Fantasmagoriques ». x.name reste le nom Cardmarket (anglais) : il sert aux liens et aux repérages.
const SEAL_TYPES_FR = [[/\b(\d+) Elite Trainer Box Case\b/i, 'Carton de $1 Coffrets Dresseur d’Élite'], [/\bElite Trainer Box Case\b/i, 'Carton de Coffrets Dresseur d’Élite'], [/\b(\d+) Booster Box Case\b/i, 'Carton de $1 displays'], [/\bBooster Box Case\b/i, 'Carton de displays'],
  [/\b(\d+) Sleeved Booster Case\b/i, 'Carton de $1 boosters sous blister'], [/\bSleeved Booster Case\b/i, 'Carton de boosters sous blister'], [/\bBuild & Battle Box Display\b/i, 'Display de coffrets Build & Battle'],
  [/\bEnhanced Booster Box\b/i, 'Display Enhanced'], [/\bBooster Box\b/i, 'Display'],
  [/\bPokémon Center Elite Trainer Box\b/i, 'Coffret Dresseur d’Élite Pokémon Center'], [/\bElite Trainer Box\b/i, 'Coffret Dresseur d’Élite'], [/\bBooster Bundle\b/i, 'Bundle de boosters'], [/\bSleeved Booster\b/i, 'Booster sous blister'],
  [/\bBuild & Battle Box\b/i, 'Coffret Build & Battle'], [/\bTheme Deck\b/i, 'Deck à thème'], [/\bPremium Figure Collection\b/i, 'Collection Premium avec figurine'], [/\bFigure Collection\b/i, 'Collection avec figurine'], [/\bPremium Collection\b/i, 'Collection Premium'], [/\bGift Box\b/i, 'Coffret cadeau'], [/\bEmpty Tin\b/i, 'Tin vide'], [/\((\d+) Cards\)/i, '($1 cartes)']];
const SEAL_DEVANT = /^(Carton de .+|Display de coffrets Build & Battle|Display Enhanced|Display|Coffret Dresseur d’Élite Pokémon Center|Coffret Dresseur d’Élite|Bundle de boosters|Booster sous blister|Coffret Build & Battle|Booster|Blister|Tin|Bundle)$/;
// Boîtes à figurine chinoises : leur nom français (« Dream Painting Collection Eevee & Friends » ne disait pas ce que c'est)
const SEAL_NOMS_FR = { 858270: 'Figurine surprise 151', 883477: 'Figurine surprise Pokémon Eau', 899777: 'Figurine surprise Évoli et ses évolutions', 911094: 'Figurine surprise Pikachu 30ᵉ Anniversaire', 903876: 'Coffret figurine Dracaufeu 30ᵉ Anniversaire' };
function sealNom(x, nom) {
  if (!x) return nom || '';
  if (UI === 'fr' && !nom && SEAL_NOMS_FR[x.id]) return SEAL_NOMS_FR[x.id];
  let n = (nom || x.name).replace(/^(?:cs|cbb|cm|151)[a-z\d.]*c: /i, ''), loc = ''; // « CBB7C: Gem Pack Vol. 7 » : le code cachait la fin du nom sur un téléphone
  const st = sealSet(x), en = st && st.name && st.name.en;
  if (en) { const l = setName(st), i = n.toLowerCase().indexOf(en.toLowerCase()); if (i >= 0 && l) { loc = l; n = n.slice(0, i).replace(/^EX $/i, /^EX /i.test(l) ? '' : '$&') + l + n.slice(i + en.length); } } // « EX Ruby & Sapphire » : EX est déjà dans « EX Rubis & Saphir »
  if (UI !== 'fr') return n;
  for (const [re, t] of SEAL_TYPES_FR) n = n.replace(re, t);
  // « 30ᵉ Anniversaire: Mewtwo Collection avec figurine » → « Collection avec figurine Mewtwo (30ᵉ Anniversaire) »
  const fg = x.fig && n.match(/^(.*?) ?(Collection (?:Premium )?avec figurine)(.*)$/);
  if (fg) { const r = (fg[1] + fg[3]).trim().match(/^([^:]+): (.+)$/); return r ? `${fg[2]} ${r[2]} (${r[1]})` : `${fg[2]} ${(fg[1] + fg[3]).trim()}`; }
  // « Flammes Fantasmagoriques Display (18 Boosters) » → « Display Flammes Fantasmagoriques (18 Boosters) »
  if (loc && n.startsWith(loc + ' ')) { const m = n.slice(loc.length + 1).match(/^(.*?)(\s*\(.*\))?$/); if (m && SEAL_DEVANT.test(m[1])) n = m[1] + ' ' + loc + (m[2] || ''); }
  return n;
}
// Logos absents chez TCGdex : même logo chez pokemontcg.io (vérifié le 24/11/2026)
const SEAL_LOGO_ALT = { ecard1: 'ecard1', xy10: 'xy10', 'sm3.5': 'sm35', 'sm7.5': 'sm75', sv01: 'sv1', sv05: 'sv5', svp: 'svp' };
const sealLogo = x => { const st = sealSet(x); if (!st || st.reg !== 'en' || SANS_LOGO.test(st.id)) return ''; const alt = SEAL_LOGO_ALT[st.id];
  return `<img class="seal-logo" src="https://assets.tcgdex.net/en/${encodeURIComponent(st.serie)}/${encodeURIComponent(st.id)}/logo.png"${alt ? ` data-alt="https://images.pokemontcg.io/${alt}/logo.png"` : ''} alt="" loading="lazy">`; };
// Image du produit : logo de l'extension si on le trouve, sinon le dessin du type (aussi si le logo ne charge pas)
/* Photos des produits scellés (11/12/2026 : « mettre des images ») : les vraies photos des boîtes de la salle 3D
   (salle3d/boites/index.json, ~2 200 produits). Sans photo : le logo de l'extension, sinon le dessin du type. On n'invente aucune image. */
let BOITES = null, boitesP = null;
const loadBoites = () => boitesP || (boitesP = fetch(surSite('salle3d/boites/index.json')).then(r => r.ok ? r.json() : null).then(j => { BOITES = j && j.actif && j.p ? j.p : {}; }).catch(() => { BOITES = {}; }).then(() => { if (pageScelles()) render(true); }));
// Image d'une boîte ('b') : la face avant à gauche, puis son côté s'il est sur la photo, et on ne montre que la face (outils/boites_salle.py).
const boiteFace = v => v[3] === 'b' && v[2] > 0;
const boiteRatio = v => +v[1] || 1;
// La photo à montrer dans une page. Une 5e valeur : le bas de la boîte a été mis à plat pour la boutique 3D, l'appli prend la photo qui a gardé
// son relief (« les displays semblent aplaties », 01/01/2027 ; outils/boites_salle.py).
const boiteSrc = v => surSite('salle3d/boites/' + (v.length > 4 ? 'relief/' : '') + v[0] + '.webp');
// La boîte d'un set, de trois quarts : son ETB, sinon sa display (boites34/, outils/boites_trois_quarts.py). Les galeries prennent celle de leur set.
const SETS_BOITE = new Set('30th base1 base2 base3 base4 base5 bw1 bw10 bw11 bw2 bw3 bw4 bw5 bw6 bw7 bw8 bw9 cel25 col1 det1 dp1 dp2 dp3 dp4 dp5 dp6 dp7 ecard1 ecard3 ex1 ex10 ex11 ex12 ex13 ex14 ex15 ex16 ex2 ex3 ex4 ex5 ex6 ex7 ex8 ex9 g1 gym1 gym2 hgss2 hgss3 hgss4 lc me01 me02 me02.5 me03 me04 me05 me06 mfb neo1 neo2 neo4 pl1 pl2 pl3 pl4 si1 sm1 sm10 sm11 sm115 sm12 sm2 sm3 sm3.5 sm4 sm5 sm6 sm7 sm7.5 sm8 sm9 sv01 sv02 sv03 sv03.5 sv04 sv04.5 sv05 sv06 sv06.5 sv07 sv08 sv08.5 sv09 sv10 sv10.5b sv10.5w swsh1 swsh10 swsh10.5 swsh11 swsh12 swsh12.5 swsh2 swsh3 swsh3.5 swsh4 swsh4.5 swsh5 swsh6 swsh7 swsh8 swsh9 xy10 xy11 xy12 xy2 xy3 xy4 xy5 xy6 xy7 xy8 xy9'.split(' '));
function setBoite(st) {
  if (!PKM || !st || st.reg !== 'en') return '';
  const id = st.id === '30th-c' ? '30th' : /^(cel25cc|swsh[\d.]+(sv|tg|gg))$/.test(st.id) ? st.id.slice(0, -2) : st.id;
  return SETS_BOITE.has(id) ? surSite('boites34/' + id + '.webp') : '';
}
function sealPhoto(x) {
  if (!BOITES) { loadBoites(); return ''; }
  // Display Gem Pack : pas de photo de la boîte, donc le sachet du même volume et « ×18 », le nombre de sachets dedans (25/12/2026)
  const gem = BOITES[804854] && /^CBB([1-7])C: .*Booster Box$/.exec(x.name);
  if (gem && !BOITES[x.id]) return `<span class="seal-photo seal-face seal-lot" style="--ra:.515;background-image:url('${surSite('salle3d/boites/900000' + gem[1] + '.webp')}')"><i>×${gem[1] < 3 ? 15 : 18}</i></span>`; // 15 dans les Vol. 1 et 2, 18 depuis le Vol. 3
  const v = BOITES[x.id]; if (!Array.isArray(v) || !/^\d+[dt]?$/.test(String(v[0]))) return '';
  const src = boiteSrc(v);
  return boiteFace(v) ? `<span class="seal-photo seal-face" style="--ra:${(+v[1] || 1).toFixed(3)};background-image:url('${src}')"></span>` : `<img class="seal-photo" src="${src}" alt="" loading="lazy">`;
}
const sealPic = (x, size) => sealPhoto(x) || `<span class="seal-ic">${SEAL_ICON(x.catFr, size)}</span>${sealLogo(x)}`;
function sealedRow(x, extra, bas = '') {
  const p = sPrice(x);
  return `<a class="line" href="#/scelle/${x.id}"><span class="thumb seal"${x.fig && !sealPhoto(x) ? ` data-an="${x.id}"` : ''}>${x.fig && !sealPhoto(x) && window.CallItOuAcheter && CallItOuAcheter.vignette(x) || sealPic(x, 26)}</span><span class="mid"><b>${esc(sealNom(x))}</b><span>${esc(x.catFr)}${x.asia ? ' · ' + langueH(sealedLangDite(x) || 'ja') : ''}${x.added && x.added > '2008' ? ' · ' + x.added.slice(0, 4) : ''}${extra ? ' · ' + extra : ''}</span>${bas}</span><span class="px"><b class="num">${p ? eur(p) : '—'}</b><span>${x.low ? 'dès ' + eur(x.low) : p ? 'cote' : 'pas de cote'}</span></span></a>`;
}
let sealedShown = 40;
/* Noms des produits scellés : en anglais (Cardmarket). « Dracaufeu » ne trouvait rien (11/12/2026) : un nom de Pokémon
   tapé en français, allemand, italien, espagnol ou portugais cherche aussi son nom anglais (« charizard »).
   Table faite une fois depuis les noms des cartes : pour chaque n° de Pokédex, le nom le plus fréquent dans chaque langue. */
let SEAL_SP = null;
function sealSpecies() {
  if (SEAL_SP) return SEAL_SP;
  const L = ['en', 'fr', 'de', 'it', 'es', 'pt'], cnt = new Map();
  for (const c of CARDS) { if (!c.dex || !c.n) continue; let m = cnt.get(c.dex); if (!m) cnt.set(c.dex, m = {}); for (const l of L) { const v = c.n[l]; if (v) { const t = m[l] || (m[l] = new Map()); t.set(v, (t.get(v) || 0) + 1); } } }
  const best = t => { let b = '', n = 0; if (t) for (const [v, k] of t) if (k > n || (k === n && v.length < b.length)) { b = v; n = k; } return b; };
  SEAL_SP = new Map();
  for (const m of cnt.values()) {
    const en = norm(best(m.en)); if (!en || /\s/.test(en)) continue;
    for (const l of L.slice(1)) { const v = norm(best(m[l])); if (v && v !== en && !/\s/.test(v) && !SEAL_SP.has(v)) SEAL_SP.set(v, en); }
  }
  return SEAL_SP;
}
// Les scellés qui répondent à ces mots. Un booster vintage cher n'y vient que si on l'a demandé (« booster base set ») : sa fiche montre ceux
// que des vendeurs bien notés disent pesés (26/12/2026) ; aucun autre booster à l'unité
const scellesDits = l => { const v = window.CallItOuAcheter && l.length > 1 && l.some(t => /^boosters?$/.test(t)) ? CallItOuAcheter.vintage : null; return (v ? SEALED.items.filter(x => x.catFr !== 'Boosters' || v(x)) : SEALED.vente).filter(x => l.every(t => sealTokOk(x, t))); };
function sealTokOk(x, t) { if (x.fig && MOT_FIG.test(t)) return true; if (x.hay.includes(t)) return true; if (x.hayLoc === undefined) x.hayLoc = DB ? norm(sealNom(x)) : undefined; if (x.hayLoc && x.hayLoc.includes(t)) return true; const en = PKM && CARDS ? sealSpecies().get(t) : ''; return !!en && x.hay.includes(en); }
// Tri « par collection » : un bloc par extension, des plus récentes aux plus anciennes (date de sortie de l'extension,
// pas la date d'ajout au catalogue). Les produits asiatiques sont à part : leurs noms ne disent pas l'extension anglaise.
const SEAL_CAT_ORDER = ['Displays', 'ETB', 'Boosters', 'Coffrets', 'Tins', 'Blisters', 'Decks', 'Kits dresseur', 'Sets complets', 'Lots'];
const SEAL_MORE = new Map(); let SEAL_OPEN = null, SEAL_PLI = null; // années et collections dépliées (« y:2026 », « c:sv10 ») ; SEAL_PLI : celles repliées là où tout est déplié
const SEAL_MENUS = { cat: [], zone: [] }, ORIGINES = { europe: 'Français, anglais…', ja: 'Japonais', zh: 'Chinois', autre: 'Autres d’Asie' };
const drapeaux = z => ({ europe: UI === 'en' ? ['en', 'fr'] : [UI, 'en'], ja: ['ja'], zh: ['zh-cn'], autre: ['ko', 'th'] }[z] || []).map(langFlag).join('');
const origineScelle = x => { const l = sealedLangDite(x) || (SEAL_CHINE.test(x.name) ? 'zh' : 'ja'); return l === 'ja' ? 'ja' : /^zh/.test(l) ? 'zh' : 'autre'; };
// Les 80 photos de la mosaïque partaient toutes ensemble et retardaient celles qu'on voit (26/12/2026) : les suivantes attendent que la page
// soit posée, ou qu'on touche ou défile. Une fois demandées, elles restent.
let mosaVue = false, mosaT = 0;
function mosaTard() {
  if (mosaVue) return ''; if (mosaT) return ' tard';
  const tout = () => { if (mosaVue) return; mosaVue = true; clearTimeout(mosaT); ['pointerdown', 'scroll', 'wheel', 'keydown'].forEach(e => removeEventListener(e, tout, true)); document.querySelectorAll('.seal-mosa.tard').forEach(x => x.classList.remove('tard')); };
  mosaT = setTimeout(tout, 2500); ['pointerdown', 'scroll', 'wheel', 'keydown'].forEach(e => addEventListener(e, tout, { capture: true, passive: true })); return ' tard';
}
// Rubrique Figurines (26/12/2026 : « un peu petit… ça donne pas spécialement envie ») : de grandes photos au lieu des lignes
function figTuile(x) {
  const p = sPrice(x), ph = sealPhoto(x), an = !ph && window.CallItOuAcheter ? CallItOuAcheter.vignette(x, undefined, 500) : '';
  return `<a class="fig-t" href="#/scelle/${x.id}"><span class="fig-im"${ph ? '' : ` data-an="${x.id}"${an ? '' : ' aria-busy="true"'}`}>${ph || an || `<span class="seal-ic">${SEAL_ICON(x.catFr, 40)}</span>`}</span><b class="fig-n">${esc(sealNom(x))}</b><span class="fig-p"><b class="num">${p ? eur(p) : '—'}</b>${x.low ? `<span>${esc('dès ' + eur(x.low))}</span>` : ''}</span></a>`;
}
function sealedResults(params, type = '') {
  if (!SEALED || !BOITES) { loadSealed(); loadBoites(); return `<div class="pad srch-ligne"><div class="chips srch-filt"></div>${type}</div><div class="pad"><div class="note">Chargement des produits scellés…</div></div>`; }
  const tokens = norm(params.get('q') || '').split(/\s+/).filter(Boolean), cat = params.get('cat') === 'Boosters' ? null : params.get('cat'); // ancien lien vers les boosters : tous les produits
  if (window.CallItSet) tokens.splice(0, tokens.length, ...CallItSet.mots(tokens).l);
  // Les langues choisies pour les cartes valent aussi ici (01/01/2027). Un produit d'Europe n'a qu'une fiche pour toutes ses langues ; en Asie, chaque origine compte à part
  const ex = excluded(), sans = f => LANGS.map(l => l[0]).filter(f).every(l => ex.has(l)), euroHidden = sans(l => !ASIA.has(l)), zhHidden = sans(l => /^zh/.test(l)), autreHidden = sans(l => ASIA.has(l) && l !== 'ja' && !/^zh/.test(l));
  const cache = x => !x.asia ? euroHidden : (o => o === 'ja' ? ex.has('ja') : o === 'zh' ? zhHidden : autreHidden)(origineScelle(x));
  const figs = cat === 'Figurines' || tokens.some(t => MOT_FIG.test(t));
  const duType = x => !cat || (cat === 'Figurines' ? x.fig : x.catFr === cat);
  const leSet = PKM && DB && params.get('set') != null ? DB.sets[+params.get('set')] : null; // venu des cartes d'un set
  // Toutes les langues mêlées, ou celle choisie dans le menu Langue ; « europe » et « asie » : anciens liens (25/12/2026)
  const vitrine = cat === 'Figurines' && !tokens.length && !leSet;
  const zone = params.get('zone') || '', dansZone = (x, z) => !z || (z === 'europe' ? !x.asia : z === 'asie' ? x.asia : x.asia && origineScelle(x) === z);
  const trouve = scellesDits(tokens).filter(x => !leSet || sealSet(x) === leSet);
  let res = trouve.filter(x => dansZone(x, zone) && duType(x));
  const asiaZone = res.length > 0 && res.every(x => x.asia), masque = x => !showHidden && !zone && cache(x), compte = f => trouve.filter(x => !masque(x) && f(x)).length;
  const typesScelles = [...new Set(Object.values(CAT_FR))].filter(k => k !== 'Boosters'); typesScelles.splice(typesScelles.indexOf('Coffrets') + 1, 0, 'Figurines');
  SEAL_MENUS.cat = [['', tr('Tous les types'), compte(x => dansZone(x, zone))], ...typesScelles.map(k => [k, tr(k), compte(x => (k === 'Figurines' ? x.fig : x.catFr === k) && dansZone(x, zone))]).filter(o => o[2] || o[0] === cat)];
  // D'office, les langues choisies pour les cartes ; une autre origine touchée ici se voit même si elle n'en fait pas partie
  SEAL_MENUS.zone = [['', S.excluded.length ? F('Mes langues') : tr('Toutes les langues'), trouve.filter(x => (showHidden || !cache(x)) && duType(x)).length, drapeauxChoisis()], ...Object.entries(ORIGINES).map(([k, n]) => [k, tr(n), trouve.filter(x => dansZone(x, k) && duType(x)).length, drapeaux(k)]).filter(o => (o[2] || o[0] === zone) && (o[0] !== 'europe' || zone === 'europe' || !sans(l => ASIA.has(l))))]; // sans langue d'Asie choisie, « Français, anglais… » répéterait « Mes langues »
  const hid = zone ? [] : res.filter(cache);
  res = res.filter(x => !masque(x));
  const sd = x => { const st = sealSet(x); return (st && st.date) || ''; };
  const ci = x => { const k = SEAL_CAT_ORDER.indexOf(x.catFr); return k < 0 ? 99 : k; };
  const byColl = (S.sort === 'pert' || S.sort === 'recent') && !asiaZone && !figs;
  const sorts = { pert: (a, b) => (b.added || '').localeCompare(a.added || ''), 'prix-': (a, b) => (sPrice(b) || 0) - (sPrice(a) || 0), 'prix+': (a, b) => (sPrice(a) || 1e9) - (sPrice(b) || 1e9), recent: (a, b) => (b.added || '').localeCompare(a.added || ''), ancien: (a, b) => (sd(a) || a.added || '9').localeCompare(sd(b) || b.added || '9') };
  res.sort(sorts[S.sort] || sorts.pert);
  if (figs) res.sort((a, b) => !sPrice(a) - !sPrice(b)); // sans prix : à la fin
  const qs = (k, v) => { const q = new URLSearchParams(params); v ? q.set(k, v) : q.delete(k); return '#/recherche?' + q; };
  let list, ordre = () => res; // ordre : celui de la page, pour passer d'un scellé au suivant (scelle-suivant.js)
  if (byColl) {
    // Années → collections → types, chaque niveau se replie. Par défaut : l'année la plus récente ouverte,
    // ses collections repliées. Pendant une recherche ou un filtre de type, tout est déplié.
    const G = new Map(); for (const x of res) { const st = sealSet(x), k = st ? st.id : ''; if (!G.has(k)) G.set(k, { st, items: [] }); G.get(k).items.push(x); }
    const groups = [...G.values()].sort((a, b) => !a.st ? 1 : !b.st ? -1 : (b.st.date || '').localeCompare(a.st.date || ''));
    for (const g of groups) g.items.sort((a, b) => ci(a) - ci(b) || (sPrice(b) || 0) - (sPrice(a) || 0));
    // Produits sans extension reconnue (coffrets à thème, tins, decks…) : rangés par type, à la fin
    const other = groups.find(g => !g.st); if (other) { groups.splice(groups.indexOf(other), 1); const T = new Map(); for (const x of other.items) { if (!T.has(x.catFr)) T.set(x.catFr, { st: null, type: x.catFr, items: [] }); T.get(x.catFr).items.push(x); } groups.push(...[...T.values()].sort((a, b) => ci(a.items[0]) - ci(b.items[0]))); }
    const Y = new Map(); for (const g of groups) { const y = g.st ? year(g.st) || '—' : F('Hors collection'); if (!Y.has(y)) Y.set(y, []); Y.get(y).push(g); }
    const all = tokens.length > 0 || !!cat || !!leSet, years = [...Y.keys()], cle = [tokens.join(' '), cat, leSet && leSet.id].join('|');
    if (!SEAL_OPEN) SEAL_OPEN = new Set(['y:' + years[0]]);
    SEAL_PLI = all ? (SEAL_PLI && SEAL_PLI.cle === cle ? SEAL_PLI : Object.assign(new Set(), { cle })) : null; // toucher une collection n'y faisait rien (25/12/2026)
    const open = k => SEAL_PLI ? !SEAL_PLI.has(k) : SEAL_OPEN.has(k);
    const range = it => { const ps = it.map(sPrice).filter(Boolean); return ps.length ? (ps.length > 1 ? eur(Math.min(...ps)) + ' – ' + eur(Math.max(...ps)) : eur(ps[0])) : ''; };
    const chev = o => `<svg class="seal-chev${o ? ' on' : ''}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    const coll = g => { const k = 'c:' + (g.st ? g.st.id : 't:' + g.type), o = open(k), types = SEAL_CAT_ORDER.filter(t => g.items.some(x => x.catFr === t)).concat([...new Set(g.items.map(x => x.catFr))].filter(t => !SEAL_CAT_ORDER.includes(t)));
      const cb = window.CallItCourbes ? window.CallItCourbes.scelle(g.st, g.items) : null, nb = F(g.items.length > 1 ? '{0} produits' : '{0} produit', g.items.length); // courbe de la display (courbes-sets.js)
      return `<button class="seal-coll" data-act="sopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}${g.st && sealLogo(g.items[0]) ? `<span class="seal-sect-logo">${sealLogo(g.items[0])}</span>` : ''}<span class="mid"><b>${g.st ? esc(setName(g.st)) : esc(g.type)}</b>${cb ? `<span>${cb.ligne}</span><span>${nb}</span></span>${cb.courbe}` : `<span>${nb} · ${range(g.items)}</span></span>`}</button>
      ${o ? (g.st ? (window.CallItSet ? CallItSet.lien(g.st) : '') + types.map(t => { const its = g.items.filter(x => x.catFr === t); return `<div class="seal-type">${esc(t)} · ${its.length}</div><div class="list">${its.map(x => sealedRow(x)).join('')}</div>`; }).join('') : `<div class="list" style="margin-top:8px">${g.items.slice().sort((a, b) => (b.added || '').localeCompare(a.added || '')).slice(0, SEAL_MORE.get(k) || 30).map(x => sealedRow(x)).join('')}</div>${g.items.length > (SEAL_MORE.get(k) || 30) ? `<button class="btn small" data-act="smore2" data-k="${esc(k)}" style="margin:10px auto 0;display:block">${voirPlus(g.items.length - (SEAL_MORE.get(k) || 30), g.items.length, n => F('Voir plus ({0} restants)', n))}</button>` : ''}`) : ''}`; };
    ordre = () => years.flatMap(y => Y.get(y)).flatMap(g => g.st ? g.items : g.items.slice().sort((a, b) => (b.added || '').localeCompare(a.added || '')));
    // « Tout déplier / Tout replier » retirés (11/12/2026) : chaque année et chaque collection se déplie d'un toucher
    list = years.map(y => { const gs = Y.get(y), k = 'y:' + y, o = open(k), n = gs.reduce((t, g) => t + g.items.length, 0);
        return `<button class="seal-year" data-act="sopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}<b>${esc(y)}</b><span class="sub">${gs[0].st ? F(gs.length > 1 ? (n > 1 ? '{0} collections · {1} produits' : '{0} collections · {1} produit') : n > 1 ? '{0} collection · {1} produits' : '{0} collection · {1} produit', gs.length, n) : F(gs.length > 1 ? '{0} types · {1} produits' : '{0} type · {1} produits', gs.length, n)}</span></button>${o ? `<div class="seal-colls">${gs.map(coll).join('')}</div>` : ''}`; }).join('');
  } else if (vitrine) {
    list = `<div class="fig-g">${res.map(figTuile).join('')}</div>`;
  } else {
    list = `<div class="list">${res.slice(0, sealedShown).map(x => sealedRow(x)).join('')}</div>
  ${res.length > sealedShown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="smore">${voirPlus(res.length - sealedShown, res.length)}</button></div>` : ''}`;
  }
  window.CallItListeScelles = { page: location.hash, ids: () => ordre().map(x => x.id) };
  // Mosaïque (idée du 11/12/2026) : quand on arrive sur les Scellés, toutes les ETB qui ont une vraie photo, de la plus récente à la
  // plus ancienne, sur deux rangées qui défilent. Toucher une boîte ouvre sa fiche. Un type choisi montre ses propres photos (25/12/2026) :
  // la mosaïque disparaissait et la liste montait de 211 px. Trop peu de photos (sets complets, lots) : les ETB restent.
  let mosa = '';
  if (!tokens.length && !vitrine) {
    // Une seule boîte par extension (la version Pokémon Center ou le carton de 10 ont la même boîte)
    const special = x => /Pok[eé]mon Center|Case|\b10\b/i.test(x.name), sortie = (a, b) => (sd(b) || b.added || '').localeCompare(sd(a) || a.added || '');
    const photos = k => { const vu = new Set(); return SEALED.vente.filter(x => (k === 'Figurines' ? x.fig && dansZone(x, zone) : dansZone(x, zone || (euroHidden ? 'asie' : 'europe')) && (!k || x.catFr === k)) && sealPhoto(x)).sort((a, b) => special(a) - special(b) || sortie(a, b)).filter(x => { const st = sealSet(x), e = st ? st.id : x.id; if (vu.has(e)) return false; vu.add(e); return true; }).sort(sortie); };
    let quoi = asiaZone ? '' : cat || 'ETB', l = photos(quoi); if (!asiaZone && l.length < 6) l = photos(quoi = 'ETB');
    const nb = SEALED.vente.filter(x => dansZone(x, zone) && x.catFr === (quoi || 'Displays')).length;
    const lien = cat && (cat === quoi || asiaZone) ? [qs('cat', ''), F('Voir tous les produits')] : quoi ? [qs('cat', 'ETB'), F('Voir les {0} ETB', nb)] : [qs('cat', 'Displays'), F('Voir les {0} displays', nb)];
    if (l.length) mosa = `<div class="seal-mosa${mosaTard()}" role="list">${l.slice(0, 80).map(x => `<a role="listitem" href="#/scelle/${x.id}" title="${esc(sealNom(x))}">${sealPhoto(x)}</a>`).join('')}</div><div class="pad" style="margin-top:6px"><a class="linkbtn small" href="${lien[0]}">${esc(lien[1])}</a></div>`;
  }
  // Allégé le 25/12/2026 : type et langue dans deux boutons qui s'agrandissent en liste ; note Cardmarket en petit, en bas
  const empty = !res.length && !hid.length;
  return `<div class="pad srch-ligne"><div class="chips srch-filt${leSet ? ' scroll' : ''}">${leSet ? `<button class="chip on" data-act="unfilter" data-k="set" aria-label="${esc(F('Retirer le filtre {0}', CallItSet.nom(leSet)))}">${esc(CallItSet.nom(leSet))} ✕</button>` : ''}${zone ? boutonMenu('origmenu', tr(ORIGINES[zone] || 'Asie'), true, tr('Langue'), drapeaux(zone)) : `<button type="button" class="btn small ce-menu" data-act="origmenu" aria-haspopup="dialog" aria-label="${esc(tr('Langue'))}">${languesVues()}${chevBas}</button>`}${boutonMenu('typemenu', tr(cat || 'Type'), !!cat, tr('Type'))}</div>${type}</div>
  ${leSet || tokens.length || vitrine || !window.CallItScellesHaut ? '' : CallItScellesHaut.html(x => dansZone(x, zone) && !masque(x) && duType(x), zone + '|' + (zone ? '' : S.excluded.join()) + '|' + (cat || ''), cat)}${leSet ? '' : mosa}${window.CallItOuAcheter && (tokens.length || leSet) ? CallItOuAcheter.enRecherche(res.filter(x => x.catFr !== 'Boosters')) : ''}${!leSet && window.CallItSet ? CallItSet.versCartes(params.get('q')) : ''}  <div class="sect between res-tete" style="padding-top:${vitrine ? 14 : 20}px"><b>${res.length.toLocaleString(LOCALE)} produit${res.length > 1 ? 's' : ''}</b><label class="sub"><span class="tri-mot">tri : </span><select data-act="sort" style="border:0;background:transparent;font-weight:600">${[['pert', asiaZone || figs ? 'plus récents' : 'par collection'], ['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['ancien', 'plus anciens']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  ${empty ? `<div class="pad stack" style="margin-top:14px">${oupsBloc('', `<span class="sub">${esc(params.get('q') ? F('Aucun produit pour « {0} ». Essaie un nom de set ou un type (Display, ETB, coffret).', params.get('q')) : F('Aucun produit de ce type ici.'))}</span>`)}</div>` : list}
  ${hid.length ? `<div class="pad srch-hid"><span>${showHidden ? 'Produits de langues exclues affichés.' : `${hid.length} produit${hid.length > 1 ? 's' : ''} masqué${hid.length > 1 ? 's' : ''} (langues exclues).`}</span><button class="linkbtn small" data-act="showhidden">${bi(showHidden, 'Voir', 'Masquer')}</button></div>` : ''}
  ${empty ? '' : `<div class="pad small muted" style="margin-top:14px">${asiaZone ? 'Cotes Cardmarket du ' + fdate(SEALED.generated) + '.' : 'Cotes Cardmarket du ' + fdate(SEALED.generated) + ', toutes langues européennes confondues.'}</div>`}`;
}
const CM_LANG = { en: 1, fr: 2, de: 3, es: 4, it: 5, 'zh-cn': 6, ja: 7, pt: 8, ko: 10, 'zh-tw': 11 };
const EBAY_WORD = { fr: 'français', de: 'deutsch', it: 'italiano', es: 'español', pt: 'português', en: 'english', ja: 'japanese', ko: 'korean', 'zh-tw': 'chinese', 'zh-cn': 'chinese', th: 'thai', id: 'indonesian' };
let sealedLang = {}; // la langue touchée sur une fiche ({ id, l }) : le produit suivant s'ouvre dans celle de l'utilisateur
// Recherche eBay d'un produit scellé (06/12/2026 : « mettre les scellés dans les envies pour avoir les enchères ») :
// son nom (anglais, comme Cardmarket), cherché dans les jeux de cartes à collectionner, boîtes vides écartées par le serveur
const sealQ = x => x.name.replace(/\s+/g, ' ').trim().slice(0, 100);
/* Deux prix côte à côte, et ce que chacun compte (24/12/2026 : « pq la cote est differente du premier prix d'achat? », puis « faut que
   ce soit plus clair, à partir de ... dans la langue ») : la moins chère dans sa langue, et la cote, la même pour toutes les langues chez
   Cardmarket. Avant, « Langue FR » était écrit à côté de cette cote, comme si elle ne valait que pour la boîte française. */
function viewSealed(id) {
  // Les photos des boîtes aussi : ouverte par un lien, la fiche montrait le logo du set au lieu de la photo du produit (24/12/2026)
  if (!SEALED || !BOITES) { loadSealed(); loadBoites(); return `<div class="top">${backBtn()}</div><div class="pad"><div class="note">Chargement…</div></div>${tabs('')}`; }
  const x = SEALED.byId.get(+id);
  if (!x) return `<div class="top">${backBtn()}</div>${impasse('Ce produit n’existe plus dans le catalogue.', [['#/recherche?t=scelles', 'Voir les scellés']])}${tabs('')}`;
  const mine = sealedCol.filter(it => it.pid === x.id), possibles = sealedLangs(x), vis = possibles.filter(l => !excluded().has(l));
  // Ma langue d'office, puis l'anglais (le japonais pour un produit asiatique), puis les autres : cet ordre ne bouge pas quand on en touche une
  const dabord = possibles.includes(S.nameLang) ? S.nameLang : sealedLangDite(x) || vis[0] || possibles[0];
  const langs = [...new Set([dabord, x.asia ? 'ja' : 'en', ...possibles])].filter(l => possibles.includes(l)), lang = sealedLang.id === x.id && langs.includes(sealedLang.l) ? sealedLang.l : dabord;
  const OA = x.catFr !== 'Boosters' && window.CallItOuAcheter; // booster à l'unité : sa cote, jamais où l'acheter ; l'appli téléphone charge ses fichiers l'un après l'autre : la page se redessine quand il arrive
  const pese = window.CallItOuAcheter && CallItOuAcheter.vintage(x); // sauf un booster vintage cher, pesé ou gradé chez un vendeur bien noté
  const annonce = OA && x.fig && !sealPhoto(x); // figurine sans photo au catalogue : celle de l'annonce eBay, dès qu'elle est lue
  return `<div class="top">${backBtn()}<h1 class="title seal-t"><span>${esc(sealNom(x))}</span></h1></div>
  <div class="pad"><div class="seal-hero ph${annonce ? ' an' : ''}">${annonce && OA.photo(x, lang) || `<div class="seal-pic">${sealPic(x, 56)}</div><span class="seal-cat">${SEAL_ICON(x.catFr, 16)} ${esc(x.catFr)}</span>`}</div>
  <div class="sub" style="margin-top:10px">${esc(x.catFr)}${x.asia ? ' · ' + tr('produit asiatique') : ' · ' + tr('édition européenne')}${x.added && x.added > '2008' ? ' · ' + F('au catalogue depuis {0}', x.added.slice(0, 4)) : ''}</div>
  <div class="prices seal-prix">${OA ? OA.depart(x, lang, undefined, true) : pese ? CallItOuAcheter.departPese(x) : ''}<div><div class="lab">${esc(tr('Cote Cardmarket'))}</div><div class="val num">${eur(sCote(x))}</div><div class="lab">${esc(tr('toutes langues'))}</div></div></div></div>
  <div class="pad btns" style="margin-top:14px"><button class="btn primary" data-act="sadd" data-id="${x.id}" data-lang="${lang}">${tr('Ajouter à ma collection')}</button><button class="btn wishbtn${wished('sealed:' + x.id) ? ' on' : ''}" data-act="heart" data-key="sealed:${x.id}" aria-pressed="${!!wished('sealed:' + x.id)}">${icon('heart', 18)} ${tr('Envie')}</button></div>
  ${sealPlus(x) ? `<div class="pad"><p class="summary">${esc(sealPlus(x))}</p></div>` : ''}
  ${window.CallItSet ? CallItSet.bande(x) : ''}
  ${window.CallItSorties ? CallItSorties.fiche(x) : ''}<div class="sect between"><h2 class="h2">Historique des prix</h2><span class="sub">toutes langues</span></div>
  <div class="pad"><div class="panel stack" style="gap:6px" id="hist" data-cm="${x.id}" data-key=""><div class="small">Chargement de l’historique…</div></div></div>
  ${OA ? `<div class="sect"><h2 class="h2 oa-titre">Où l’acheter</h2></div>
  <div class="pad">${OA.bloc(x, lang, langs)}</div>` : ''}
  ${mine.length ? `<div class="sect"><h2 class="h2">Dans ma collection</h2></div><div class="list">${mine.map(it => `<div class="line"><span class="mid"><b>${esc(LANG[it.lang] ? LANG[it.lang].name : it.lang)} · ${it.qty || 1} ×</b><span>payé ${it.paid != null ? money(it.paid, it.cur) : '—'}${it.date ? ' · ' + esc(it.date) : ''}</span></span><button class="btn small" data-act="sdel" data-id="${it.id}">Retirer</button></div>`).join('')}</div>` : ''}
  ${pese ? CallItOuAcheter.peses(x) : ''}
  <div style="height:20px"></div>${tabs('')}`;
}
function openSealedSheet(pid, lang) {
  const x = SEALED && SEALED.byId.get(+pid); if (!x) return;
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(sealNom(x))}</b>
  <label class="field">Langue<select name="lang">${sealedLangs(x).map(l => `<option value="${l}" ${l === lang ? 'selected' : ''}>${LANG[l].name}</option>`).join('')}</select></label>
  <div class="row"><label class="field" style="flex:1">Prix payé (${esc(userCur())})<input name="paid" inputmode="decimal" placeholder="ex. 45"></label><label class="field" style="width:96px">Quantité<input name="qty" type="number" min="1" max="999" value="1"></label></div>
  <label class="field">Date d'achat<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
  <div class="btns"><button class="btn" value="cancel">Annuler</button><button class="btn primary" value="ok">Ajouter</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  d.addEventListener('close', () => {
    if (d.returnValue === 'ok') { const paid = parseFloat(String(f.paid.value).replace(/\s/g, '').replace(',', '.')); sealedCol.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: x.id, lang: f.lang.value, qty: Math.max(1, parseInt(f.qty.value, 10) || 1), paid: isNaN(paid) ? null : paid, cur: userCur(), date: f.date.value }); saveSealed(); toast('Ajouté à ta collection'); render(); }
    d.remove();
  });
  d.showModal();
}
function sealedValue() { if (!SEALED) return 0; return mesScelles().reduce((s, it) => { const x = SEALED.byId.get(it.pid); return s + (x ? prixAff(sPrice(x)) || 0 : 0) * (it.qty || 1); }, 0); }
function mySealedBlock() {
  if (!mesScelles().length) return '';
  if (!SEALED) { loadSealed(); return ''; }
  const rows = sealedCol.map(it => [it, SEALED.byId.get(it.pid)]).filter(r => r[1]);
  return `<div class="sect between"><h2 class="h2">Mes scellés</h2><span class="sub">${money(sealedValue())}</span></div><div class="list">${rows.map(([it, x]) => sealedRow(x, (x.asia ? '' : langueH(it.lang) + ' · ') + (it.qty || 1) + ' ×')).join('')}</div>`;
}
