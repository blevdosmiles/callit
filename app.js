/* CallIt! · appli web (PWA), sans dépendance.
   Données : data/cards.json (TCGdex + guide de prix public Cardmarket), data/rates.json (taux BCE).
   Tout ce que l'utilisateur saisit reste sur son appareil (localStorage). */
'use strict';

/* ---------- Réglages et stockage local ---------- */
const STORE = 'callit.v1.';
const load = (k, d) => { try { const v = localStorage.getItem(STORE + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch (e) { toast("Impossible d'enregistrer sur cet appareil"); } };
// Sécurité : les éléments de la collection peuvent venir d'un fichier importé ou du compte. On remet chaque champ
// au bon type (nombres pour les quantités et prix, identifiants simples) avant de les afficher.
const SAFE_ID = v => String(v == null ? '' : v).replace(/[^\w.:-]/g, '').slice(0, 80);
const NUMV = (v, d) => { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; };
function cleanRow(o, kind) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const r = Object.assign({}, o); r.id = SAFE_ID(o.id); if (!r.id) return null;
  for (const k of ['folder', 'from']) if (k in r) r[k] = SAFE_ID(r[k]);
  for (const k of ['lang', 'cond', 'cur']) if (k in r && r[k] != null) r[k] = String(r[k]).replace(/[^\w-]/g, '').slice(0, 12);
  if ('qty' in r) r.qty = Math.max(1, Math.round(NUMV(r.qty, 1)));
  for (const k of ['paid', 'max', 'val', 'goal']) if (k in r) r[k] = r[k] == null || r[k] === '' ? null : NUMV(r[k], null);
  for (const k of ['rev', 'sell']) if (k in r) r[k] = r[k] === true;
  if ('pid' in r && typeof r.pid !== 'number') r.pid = SAFE_ID(r.pid);
  for (const k of ['key', 'was', 'grader', 'grade', 'date', 'note', 'name', 'added', 'created', 'game']) if (k in r && r[k] != null && typeof r[k] !== 'string') r[k] = String(r[k]);
  if (kind === 'deck') r.list = Array.isArray(o.list) ? o.list.filter(Array.isArray).map(x => [Math.max(0, Math.round(NUMV(x[0], 1))), ...x.slice(1, 6).map(v => v == null ? v : String(v))]) : [];
  return r;
}
const cleanList = (a, kind) => Array.isArray(a) ? a.map(x => cleanRow(x, kind)).filter(Boolean) : [];

const LANGS = [
  ['fr', 'Français', 'FR'], ['it', 'Italien', 'IT'], ['en', 'Anglais', 'EN'], ['es', 'Espagnol', 'ES'],
  ['de', 'Allemand', 'DE'], ['pt', 'Portugais', 'PT'], ['ja', 'Japonais', 'JA'], ['ko', 'Coréen', 'KO'],
  ['zh-tw', 'Chinois traditionnel', 'ZH-T'], ['zh-cn', 'Chinois simplifié', 'ZH-S'], ['th', 'Thaï', 'TH'], ['id', 'Indonésien', 'ID']
];
const LANG = Object.fromEntries(LANGS.map(([c, n, s]) => [c, { name: n, short: s }]));
const LANG_OF = { en: 'anglaise', fr: 'française', de: 'allemande', es: 'espagnole', it: 'italienne', pt: 'portugaise', ja: 'japonaise', ko: 'coréenne', 'zh-tw': 'chinoise (trad.)', 'zh-cn': 'chinoise (simpl.)', th: 'thaïe', id: 'indonésienne' };
const ASIA = new Set(['ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id']);
const ASIA_NOTE = 'Vendue surtout hors Europe : port et douane en plus';

const CONDS = [['MT', 'Mint'], ['NM', 'Near Mint'], ['EX', 'Excellent'], ['GD', 'Good'], ['LP', 'Light Played'], ['PL', 'Played'], ['PO', 'Poor']];
/* États en couleur, du vert (Mint) au rouge foncé (Poor), mêmes teintes que le guide des états (scan-continu.js) ; le texte reste écrit (04/12/2026, Jérémie) */
const COND_COL = { MT: '#0a7a44', NM: '#368439', EX: '#8aa833', GD: '#c99a12', LP: '#d9761f', PL: '#cc4b2e', PO: '#a8261d' };
const condDot = k => `<i class="cnd-d" style="--c:${COND_COL[k] || '#888'}" aria-hidden="true"></i>`;
/* Petits drapeaux dessinés pour les langues (les drapeaux emoji ne s'affichent pas sous Windows), toujours avec le nom écrit à côté :
   anglais = Royaume-Uni (comme Cardmarket), espagnol = Espagne, portugais = Portugal */
const LANG_FLAG = (() => {
  const FL = b => `<svg class="lg-flag" viewBox="0 0 30 20" aria-hidden="true">${b}</svg>`, R = (x, w, f, y = 0, h = 20) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  return {
    fr: FL(R(0, 10, '#002654') + R(10, 10, '#fff') + R(20, 10, '#CE1126')),
    it: FL(R(0, 10, '#009246') + R(10, 10, '#fff') + R(20, 10, '#CE2B37')),
    en: FL('<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6"/><path d="M15 0V20M0 10H30" stroke="#C8102E" stroke-width="3.4"/>'),
    es: FL(R(0, 30, '#AA151B') + R(0, 30, '#F1BF00', 5, 10)),
    de: FL(R(0, 30, '#000', 0, 7) + R(0, 30, '#DD0000', 6.6, 6.8) + R(0, 30, '#FFCE00', 13.3, 6.7)),
    pt: FL(R(0, 30, '#DA291C') + R(0, 12, '#046A38') + '<circle cx="12" cy="10" r="3.6" fill="#FFE900"/>'),
    ja: FL(R(0, 30, '#fff') + '<circle cx="15" cy="10" r="6" fill="#BC002D"/>'),
    ko: FL(R(0, 30, '#fff') + '<path d="M10 10a5 5 0 0 1 10 0z" fill="#CD2E3A"/><path d="M10 10a5 5 0 0 0 10 0z" fill="#0047A0"/><g stroke="#000" stroke-width="1.2"><path d="M4 4l3 2M4.6 3l3 2M23 4l-3 2M22.4 3l-3 2M4 16l3-2M4.6 17l3-2M23 16l-3-2M22.4 17l-3-2"/></g>'),
    // Chinois : pas de drapeau (simplifié / traditionnel ne correspondent pas à un seul pays), une étiquette 简 / 繁
    'zh-cn': FL(R(0, 30, '#DE2910') + '<text x="15" y="15.2" font-size="14" font-weight="700" fill="#fff" text-anchor="middle" font-family="sans-serif">简</text>'),
    'zh-tw': FL(R(0, 30, '#DE2910') + '<text x="15" y="15.2" font-size="14" font-weight="700" fill="#fff" text-anchor="middle" font-family="sans-serif">繁</text>'),
    th: FL(R(0, 30, '#A51931') + R(0, 30, '#F4F5F8', 3.3, 13.4) + R(0, 30, '#2D2A4A', 6.7, 6.6)),
    id: FL(R(0, 30, '#fff') + R(0, 30, '#CE1126', 0, 10)),
  };
})();
const langFlag = l => LANG_FLAG[l] || '';
const COND_RANK = Object.fromEntries(CONDS.map(([c], i) => [c, i]));
const GRADERS = ['PSA', 'CGC', 'BGS', 'PCA', 'AP Grading', 'Autre'];

// Pays → devise (la Bulgarie est passée à l'euro le 1er janvier 2026)
const COUNTRIES = [
  ['FR', 'France', 'EUR', 'fr'], ['IT', 'Italie', 'EUR', 'it'], ['BE', 'Belgique', 'EUR', 'befr'], ['LU', 'Luxembourg', 'EUR', 'fr'],
  ['DE', 'Allemagne', 'EUR', 'de'], ['AT', 'Autriche', 'EUR', 'at'], ['ES', 'Espagne', 'EUR', 'es'], ['PT', 'Portugal', 'EUR', 'es'],
  ['NL', 'Pays-Bas', 'EUR', 'nl'], ['IE', 'Irlande', 'EUR', 'ie'], ['FI', 'Finlande', 'EUR', 'de'], ['GR', 'Grèce', 'EUR', 'de'],
  ['HR', 'Croatie', 'EUR', 'de'], ['SI', 'Slovénie', 'EUR', 'de'], ['SK', 'Slovaquie', 'EUR', 'de'], ['EE', 'Estonie', 'EUR', 'de'],
  ['LV', 'Lettonie', 'EUR', 'de'], ['LT', 'Lituanie', 'EUR', 'de'], ['MT', 'Malte', 'EUR', 'co.uk'], ['CY', 'Chypre', 'EUR', 'co.uk'],
  ['BG', 'Bulgarie', 'EUR', 'de'], ['MC', 'Monaco', 'EUR', 'fr'],
  ['GB', 'Royaume-Uni', 'GBP', 'co.uk'], ['CH', 'Suisse', 'CHF', 'ch'], ['SE', 'Suède', 'SEK', 'de'], ['DK', 'Danemark', 'DKK', 'de'],
  ['NO', 'Norvège', 'NOK', 'de'], ['PL', 'Pologne', 'PLN', 'pl'], ['CZ', 'Tchéquie', 'CZK', 'de'], ['HU', 'Hongrie', 'HUF', 'de'],
  ['RO', 'Roumanie', 'RON', 'de'], ['IS', 'Islande', 'ISK', 'co.uk'], ['US', 'États-Unis', 'USD', 'com'], ['CA', 'Canada', 'CAD', 'ca'],
  ['JP', 'Japon', 'JPY', 'com'], ['AU', 'Australie', 'AUD', 'com.au']
];
const COUNTRY = Object.fromEntries(COUNTRIES.map(([c, n, cur, eb]) => [c, { name: n, cur, ebay: eb }]));
// eBay du pays choisi. La Belgique a une adresse à part (befr.ebay.be).
const ebayDomain = () => { const d = (COUNTRY[S.country] || COUNTRY.FR).ebay; return d === 'befr' ? 'be' : d; };
const ebayHome = () => { const d = (COUNTRY[S.country] || COUNTRY.FR).ebay; return d === 'befr' ? 'https://www.befr.ebay.be' : 'https://www.ebay.' + d; };
// Lien eBay : lien partenaire dès que possible (numéro de campagne dans encheres.js), toujours signalé à côté du lien
const ebayLink = u => (window.callitPartnerLink ? window.callitPartnerLink(u) : { url: u, partner: false });
const linkTag = l => F(l.partner ? 'lien partenaire' : 'lien externe, sans commission');

// Pays deviné au premier lancement : d'abord le fuseau horaire (là où vit la personne : un Français en Italie a
// son navigateur en français mais vend et achète en Italie ; vu le 04/12/2026), sinon la langue du navigateur.
const TZ_PAYS = { Paris: 'FR', Rome: 'IT', Brussels: 'BE', Luxembourg: 'LU', Berlin: 'DE', Busingen: 'DE', Vienna: 'AT', Madrid: 'ES',
  Lisbon: 'PT', Amsterdam: 'NL', Dublin: 'IE', Helsinki: 'FI', Athens: 'GR', Zagreb: 'HR', Ljubljana: 'SI', Bratislava: 'SK',
  Tallinn: 'EE', Riga: 'LV', Vilnius: 'LT', Malta: 'MT', Nicosia: 'CY', Famagusta: 'CY', Sofia: 'BG', Monaco: 'MC', London: 'GB',
  Zurich: 'CH', Stockholm: 'SE', Copenhagen: 'DK', Oslo: 'NO', Warsaw: 'PL', Prague: 'CZ', Budapest: 'HU', Bucharest: 'RO',
  Reykjavik: 'IS', San_Marino: 'IT', Vatican: 'IT', Canary: 'ES', Madeira: 'PT', Azores: 'PT', Tokyo: 'JP',
  Toronto: 'CA', Vancouver: 'CA', Montreal: 'CA', Edmonton: 'CA', Winnipeg: 'CA', Halifax: 'CA', Regina: 'CA', St_Johns: 'CA',
  New_York: 'US', Chicago: 'US', Denver: 'US', Phoenix: 'US', Los_Angeles: 'US', Anchorage: 'US', Honolulu: 'US', Detroit: 'US', Boise: 'US' };
function guessCountry() {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (/^Australia\//.test(z)) return 'AU';
    const c = TZ_PAYS[z.split('/').pop()];
    if (c && COUNTRY[c]) return c;
  } catch (e) { /* rien */ }
  const tags = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || LOCALE]);
  for (const t of tags) { const m = /-([A-Za-z]{2})\b/.exec(t); if (m && COUNTRY[m[1].toUpperCase()]) return m[1].toUpperCase(); }
  const l = (tags[0] || 'fr').slice(0, 2).toLowerCase();
  return { it: 'IT', de: 'DE', es: 'ES', pt: 'PT', nl: 'NL', en: 'GB', pl: 'PL', sv: 'SE', da: 'DK' }[l] || 'FR';
}

const S = Object.assign({
  game: 'pkm',                // jeu affiché : 'pkm' | 'mtg' | 'ygo' | 'op' | 'lor' | 'fab' | 'rb' | 'gun' | 'dg' | 'sport'
  face: null,                 // 'galerie' | 'marche' (choisi au premier lancement)
  country: guessCountry(),
  currency: 'auto',           // 'auto' = devise du pays
  nameLang: ['fr', 'de', 'es', 'it'].includes(UI) ? UI : 'en', // langue des noms de cartes (suit la langue de l'appli au départ)
  excluded: [],               // langues exclues
  exclSearch: true,           // appliquer l'exclusion à la recherche et à la Galerie
  minCond: 'EX',              // état minimum pour acheter (liens Cardmarket) ; la collection montre toujours tout
  sort: 'pert',
  theme: 'auto'              // 'auto' | 'clair' | 'sombre'
}, load('settings', {}));
const saveS = () => save('settings', S);
// Langues de départ : la sienne + anglais + japonais ; le reste s'ajoute avec « + »
const defaultLangs = () => [...new Set([S.nameLang, 'en', 'ja'])].filter(l => LANG[l]);
const presetLangs = () => { if (!S.langsSet && !S.face) S.excluded = LANGS.map(l => l[0]).filter(c => !defaultLangs().includes(c)); };
let collection = cleanList(load('collection', []), 'card');   // [{id, key, lang, cond, rev, grader, grade, val, qty, paid, cur, date, note}]
let anyLang = new Set(load('anyLang', [])); // cartes « n'importe quelle langue me va »
const saveCol = () => { save('collection', collection); syncSoon(); };

/* ---------- Thème clair / sombre ---------- */
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const dark = S.theme === 'sombre' || (S.theme === 'auto' && darkMQ && darkMQ.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#18181b' : (S.face === 'marche' ? '#ffffff' : '#ebebe8');
}
applyTheme();
if (darkMQ) (darkMQ.addEventListener ? darkMQ.addEventListener('change', applyTheme) : darkMQ.addListener(applyTheme));

/* ---------- Données ---------- */
/* ---------- Jeux de cartes ---------- */
// Pokémon : data/cards.json (TCGdex). Autres jeux : data/jeux/<code>.json (même format), préparés chaque semaine
// par .github/workflows/jeux.yml. cm = chemin du jeu sur Cardmarket.
const GAMES = {
  pkm: { name: 'Pokémon', file: 'data/cards.json', cm: 'Pokemon', ebay: 'pokemon', size: '63 × 88 mm' },
  mtg: { name: 'Magic', long: 'Magic: The Gathering', file: 'data/jeux/mtg.json', cm: 'Magic', ebay: 'mtg', size: '63 × 88 mm' },
  ygo: { name: 'Yu-Gi-Oh!', file: 'data/jeux/ygo.json', cm: 'YuGiOh', ebay: 'yugioh', size: '59 × 86 mm' },
  op: { name: 'One Piece', long: 'One Piece Card Game', file: 'data/jeux/op.json', cm: 'OnePiece', ebay: 'one piece', size: '63 × 88 mm' },
  lor: { name: 'Lorcana', long: 'Disney Lorcana', file: 'data/jeux/lor.json', cm: 'Lorcana', ebay: 'lorcana', size: '63 × 88 mm' },
  fab: { name: 'Flesh and Blood', file: 'data/jeux/fab.json', cm: 'FleshAndBlood', ebay: 'flesh and blood', size: '63 × 88 mm' },
  rb: { name: 'Riftbound', long: 'Riftbound (League of Legends)', file: 'data/jeux/rb.json', cm: 'Riftbound', ebay: 'riftbound', size: '63 × 88 mm' },
  gun: { name: 'Gundam', long: 'Gundam Card Game', file: 'data/jeux/gun.json', cm: 'Gundam', ebay: 'gundam card game', size: '63 × 88 mm' },
  dg: { name: 'Digimon', long: 'Digimon Card Game', file: 'data/jeux/dg.json', cm: 'Digimon', ebay: 'digimon card', size: '63 × 88 mm' },
  // Sport : pas de base de cartes, chacun ajoute les siennes (sport.js)
  sport: { name: 'Sport', long: 'Cartes de sport', file: 'data/jeux/sport.json', cm: '', ebay: 'card', size: '63,5 × 88,9 mm' }
};
if (!GAMES[S.game]) S.game = 'pkm';
// Le jeu d'une carte, d'après sa clé (« op:OP-10:… » ; « en:… », « ja:… », « cm:… » pour Pokémon)
const jeuDeCle = k => { const m = /^(en|ja|cm|mtg|ygo|op|lor|fab|rb|gun|dg):/.exec(k || ''); return !m ? '' : GAMES[m[1]] ? m[1] : 'pkm'; };
// Carte ouverte par un lien (fiche ou « Je cherche cette carte ») : l'appli s'ouvre dans le jeu de cette carte, même règle que
// demarrage.js. Avant (24/12/2026), une carte One Piece partagée donnait « Carte introuvable » chez qui a l'appli réglée sur Pokémon.
const jeuDuLien = () => { const m = /^#\/?(?:carte|cherche)\/([^?\/]+)/.exec(location.hash); try { return m ? jeuDeCle(decodeURIComponent(m[1])) : ''; } catch (e) { return ''; } };
// Jeu affiché : il peut changer sans recharger la page (switchGame), d'où « let »
if (!S.face) S.game = jeuDuLien() || S.game; // toute première visite, venue par une carte One Piece : c'est son jeu de départ
let GAME = jeuDuLien() || S.game, PKM = GAME === 'pkm', GI = GAMES[GAME];
const noteJeu = () => { document.documentElement.dataset.jeu = GAME; }; noteJeu(); // pour le style : ce qui n'existe que pour un jeu
// Clé d'une carte d'un autre jeu que celui chargé (« mtg:… », « en:… » pour Pokémon) : on la garde telle quelle
const otherGameKey = k => !!k && (PKM ? /^(mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.test(k) : /^(en|ja|mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.test(k) && !k.startsWith(GAME + ':'));
let SPORT_ON = GAME === 'sport'; // cartes de sport : clés « sport:<id> », ajoutées par l'utilisateur (sport.js)
const knownKey = k => BYKEY.has(k) || otherGameKey(k) || (SPORT_ON && /^sport:/.test(k || ''));
const SRC = () => (DB && DB.priceSource) || 'Cardmarket';
// Source du prix d'une carte : celle du jeu, sauf les impressions Yu-Gi-Oh! pas encore reliées à Cardmarket (« pu » : prix TCGplayer)
const SRCc = c => (c && c.pu ? 'TCGplayer' : SRC());
function gameChips() {
  const cur = switching || GAME; // pendant un changement de jeu, le jeu touché reste allumé avec son petit cercle
  return `<div class="chips scroll gamechips" role="group" aria-label="Jeu de cartes">${shownGames().map(([k, g]) => `<button class="chip${k === cur ? ' on' : ''}${k === switching ? ' busy' : ''}" data-act="gamechip" data-v="${k}" aria-pressed="${k === cur}">${esc(g.name)}</button>`).join('')}</div>`;
}
// Le jeu d'une ligne de la collection, des envies ou des ventes, d'après sa clé (les produits scellés sont tous Pokémon)
const gameOf = k => { const m = /^(mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.exec(k || ''); return m ? m[1] : 'pkm'; };
// La rangée des jeux, en haut de Ma collection et de Vendre : ces écrans montrent un seul jeu, celui qui est ouvert ; elle dit combien
// il y a dans les autres et change de jeu sans quitter l'écran (data-ce="game", collection-ecran.js). Elle n'était que sur Mes cartes
// (24/12/2026) : ailleurs, ce qui venait d'un autre jeu était compté sans être montré. l : [jeu, nombre] de chaque ligne de l'écran.
// On y voit les jeux de l'écran et ceux de la collection (le sport n'a que Mes cartes) ; rien pour qui n'a qu'un jeu.
function gamesRow(l) {
  const n = new Map(Object.keys(GAMES).map(g => [g, 0])), cur = switching || GAME, miens = new Set(collection.map(it => gameOf(it.key)));
  for (const [g, q] of l) if (n.has(g)) n.set(g, n.get(g) + q);
  const vus = [...n].filter(([g, q]) => q > 0 || g === cur || (miens.has(g) && g !== 'sport'));
  if (vus.length < 2) return '';
  queueMicrotask(jeuEnVue);
  return `<div class="pad ce-games" role="group" aria-label="${esc(F('Jeu de cartes'))}">${vus.map(([g, q]) => `<button class="ce-game${g === cur ? ' on' : ''}${g === switching ? ' busy' : ''}" data-ce="game" data-v="${g}" aria-pressed="${g === cur}"><b>${esc(GAMES[g].name)}</b><span class="num">${q.toLocaleString(LOCALE)}</span></button>`).join('')}</div>`;
}
// Avec quatre jeux ou plus, la rangée défile : elle garde sa place d'un affichage à l'autre, et le jeu ouvert reste en vue. Posé juste
// après l'écran, avant qu'il ne soit peint.
let jeuxX = 0;
function jeuEnVue() {
  const on = document.querySelector('#app .ce-game.on'), r = on && on.parentNode; if (!r || r.scrollWidth <= r.clientWidth) return;
  r.scrollLeft = jeuxX;
  const a = on.getBoundingClientRect(), z = r.getBoundingClientRect();
  if (a.left < z.left + 16) r.scrollLeft -= z.left + 16 - a.left; else if (a.right > z.right - 16) r.scrollLeft += a.right - z.right + 16;
  jeuxX = r.scrollLeft;
  r.addEventListener('scroll', () => { jeuxX = r.scrollLeft; }, { passive: true });
}
// Changer de jeu, sans recharger la page : le jeu touché s'allume tout de suite (petit cercle qui tourne), l'écran reste
// affiché et utilisable pendant que ses cartes se téléchargent et se préparent, puis seule la page est refaite.
// Un jeu déjà ouvert pendant la visite revient immédiatement (ses cartes sont gardées en mémoire).
let switching = '';
const markGame = (g, busy) => document.querySelectorAll('[data-act="gamechip"], [data-ce="game"]').forEach(b => { const on = b.dataset.v === g; b.classList.toggle('on', on); b.classList.toggle('busy', on && busy); b.setAttribute('aria-pressed', on); });
async function switchGame(g, page) { // page : celle où l'on reste (rangée des jeux de Ma collection et de Vendre)
  if (g === GAME && !switching && S.game !== g) { S.game = g; saveS(); emprunt = null; } // jeu ouvert par un lien, choisi maintenant pour de bon
  if (!GAMES[g] || (g === GAME && !switching) || g === switching) return;
  switching = g;
  markGame(g, !GAME_MEM.has(g));
  document.querySelectorAll('select[data-act="game"]').forEach(x => { x.value = g; });
  let b;
  try { b = await fetchGame(g); } catch (e) {
    if (switching !== g) return;
    switching = ''; markGame(GAME, false); document.querySelectorAll('select[data-act="game"]').forEach(x => { x.value = GAME; });
    toast(F('Impossible de charger les cartes. Vérifie ta connexion.')); return;
  }
  if (switching !== g) return; // un autre jeu a été touché entre-temps
  switching = '';
  S.game = g; saveS(); emprunt = null;
  setGame(b);
  // On reste sur la recherche (avec le même mot cherché) ou sur le quiz (24/12/2026 : choisir un autre jeu dans le quiz renvoyait à
  // l'accueil), sinon on revient à l'accueil ; les filtres de l'ancien jeu (set…) sont retirés
  const r = location.hash.split('?')[0], q = new URLSearchParams(location.hash.split('?')[1] || '').get('q');
  const to = page || (r === '#/recherche' ? '#/recherche' + (q ? '?q=' + encodeURIComponent(q) : '') : r === '#/quiz' ? '#/quiz' : '#/');
  if (location.hash === to || (to === '#/' && (r === '' || r === '#' || r === '#/'))) { render(); window.scrollTo(0, 0); } else location.hash = to;
  prepareHay(); fzWarm(); chargerImages(b);
  if (b.g === 'pkm') loadCmExtra(b); // cartes hors base, une fois par visite
}
// Carte d'un autre jeu ouverte par un lien (24/12/2026) : ses cartes se chargent, puis la page s'affiche. Le jeu choisi (S.game) ne
// change pas. emprunt : le jeu à retrouver (g) et la page quittée pour cette carte. Revenu à cette page ou à un onglet du bas, on le retrouve.
let emprunt = GAME !== S.game ? { g: S.game, page: '' } : null, jeuOuvre = null;
function ouvreJeu(g) { // vrai : la page attend ses cartes
  if (!g || g === GAME) return false;
  const pose = b => {
    if (!emprunt) emprunt = { g: GAME, page: pageAvant }; else if (emprunt.g === g) emprunt = null;
    setGame(b); setTimeout(() => { prepareHay(); fzWarm(); chargerImages(b); if (g === 'pkm') loadCmExtra(b); }, 0);
  };
  if (GAME_MEM.has(g)) { jeuOuvre = null; pose(GAME_MEM.get(g)); return false; }
  const attente = (phrase, bouton) => { app.innerHTML = `<div class="top top-start">${backBtn()}</div><div class="loading"><div class="title">${bouton ? logo(30) : '<span class="cl-mix" style="font-size:30px"></span>'}</div><div class="sub">${esc(phrase)}</div>${bouton || ''}</div>${tabs('')}`; };
  const h = location.hash;
  if (jeuOuvre && jeuOuvre.g === g && jeuOuvre.h === h && app.querySelector('.loading')) return true;
  attente(F('Chargement des cartes {0}…', GAMES[g].name)); window.CallItLogoAnime?.scan(app);
  if (jeuOuvre && jeuOuvre.g === g) { jeuOuvre.h = h; return true; }
  const moi = jeuOuvre = { g, h };
  fetchGame(g).then(b => {
    if (jeuOuvre !== moi) return; jeuOuvre = null;
    if (location.hash === moi.h) { pose(b); render(); } // sinon l'utilisateur est parti ailleurs entre-temps
  }).catch(() => { if (jeuOuvre !== moi) return; jeuOuvre = null; if (location.hash === moi.h) attente(F('Impossible de charger les cartes. Vérifie ta connexion.'), `<button class="btn" data-act="reload">${tr('Recharger')}</button>`); });
  return true;
}
// Mes jeux (Réglages) : seuls ces jeux sont proposés (boutons de l'accueil). Le jeu affiché en fait toujours partie.
// Par défaut, le seul jeu affiché : avec un seul jeu, les boutons de jeu n'apparaissent pas (modèle d'écran du 27/11/2026).
// Sport caché aux nouveaux (04/12/2026, Jérémie) : pas encore de base de cartes ni de cote. Reste visible pour qui
// l'a déjà choisi ou y a rangé des cartes.
const gameShown = k => k !== 'sport' || GAME === 'sport' || (Array.isArray(S.jeux) && S.jeux.includes('sport')) || collection.some(x => String(x.key || '').startsWith('sport:'));
const shownGames = () => Object.entries(GAMES).filter(([k]) => gameShown(k));
function myGames() {
  const j = Array.isArray(S.jeux) ? S.jeux : [];
  return Object.keys(GAMES).filter(k => k === GAME || j.includes(k));
}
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
  return { jour: j.jour, guide: j.guide, has: id => pos.has(id), get: (id, f) => (pos.has(id) ? val(f, pos.get(id)) : null), row: (id, fields) => (pos.has(id) ? fields.map(f => val(f, pos.get(id))) : null) };
}
const loadPricesPlus = () => prixPlusLoading || (prixPlusLoading = fetch('data/prix_plus.json').then(r => r.ok ? r.json() : null).then(readPrices).then(pp => (PRIX_PLUS = pp)).catch(() => null));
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
let ratesTried = false, ratesLive = false, prixLu = null; // prixLu : dernier relevé des prix lu (data/prix.json), repris si Pokémon revient
async function fetchGame(g) {
  if (GAME_MEM.has(g)) { const b = GAME_MEM.get(g); GAME_MEM.delete(g); GAME_MEM.set(g, b); return b; }
  const pkm = g === 'pkm';
  // Téléchargements déjà lancés par demarrage.js dès le début du chargement de la page (même jeu) : on les reprend, une seule
  // fois (les cartes sont complétées sur place)
  const P = window.CALLIT_PRE, pre = P && P.game === g && P.cards ? P : null;
  const base = pre ? pre.cards.then(d => ({ d, fichier: pre.lu || GAMES[g].file })) : chargerBase(g);
  if (pre) pre.cards = null;
  const [lu, rates, prix] = await Promise.all([
    base,
    ratesTried ? null : ((P && P.rates) || getJson('data/rates.json').catch(() => null)),
    pkm ? (prixLu || (P && P.prix) || fetch('data/prix.json').then(r => r.ok ? r.json() : null).catch(() => null)) : null
  ]);
  if (rates && RATES.approx) RATES = rates;
  ratesTried = true;
  const db = lireBase(lu.d);
  if (!db || !Array.isArray(db.cards) || !Array.isArray(db.sets)) throw new Error('cartes illisibles');
  // Applis des stores : les images des autres jeux (img/) sont sur le site, pas dans l'appli
  if (NATIF && typeof db.imageBase === 'string' && !/^https?:/.test(db.imageBase)) db.imageBase = 'https://callitcards.com/' + db.imageBase;
  const b = { g, db, fichier: lu.fichier, cards: null, bykey: new Map(), prix: null, dup: new Set(), extraN: 0, extra: false, hayAt: 0, cache: null, imagesP: null };
  const pj = pkm ? readPrices(prix) : null;
  if (pkm && prix) prixLu = prix;
  if (pj && pj.guide.slice(0, 19) >= String(db.generated || '').slice(0, 19)) { // jamais un relevé plus vieux que la base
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
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], set = db.sets[c.s];
    c.idx = i; c.set = set;
    c.langs = pkm ? regLangs[set.reg].filter(l => c.n[l]) : (c.lg ? [c.lg] : Object.keys(c.n).filter(l => LANG[l]));
    c.hay = null;
    c.key = (pkm ? set.reg : g) + ':' + set.id + ':' + c.num;
    c.numN = String(c.num).replace(/^0+(?=\d)/, '').toLowerCase();
    b.bykey.set(c.key, c);
  }
  b.cards = cards.slice(); // les cartes hors base (loadCmExtra) s'ajoutent à cette liste, pas à la base
  if (pkm) {
    const vus = new Set(); for (const c of cards) if (c.cm) { if (vus.has(c.cm)) b.dup.add(c.cm); else vus.add(c.cm); }
    // Une carte « hors base » (clé cm:numéro) a pu entrer dans la base depuis : collections et envies la retrouvent sous son ancienne clé
    for (const c of cards) if (c.cm && !b.bykey.has('cm:' + c.cm)) b.bykey.set('cm:' + c.cm, c);
  }
  GAME_MEM.set(g, b);
  while (GAME_MEM.size > GAME_MEM_MAX) { const old = [...GAME_MEM.keys()].find(k => k !== g && k !== GAME); if (!old) break; GAME_MEM.delete(old); }
  return b;
}
// Rend un jeu actif : ses cartes deviennent celles de l'appli, et tout ce qui avait été calculé pour l'ancien jeu est oublié
function setGame(b) {
  const prev = GAME, old = GAME_MEM.get(prev);
  // Ce qui a été calculé pour le jeu qu'on quitte (accueil, illustrateurs, indices…) est rangé avec lui : y revenir est immédiat
  if (old && old !== b && DB === old.db) { old.hayAt = hayAt; old.cache = { artistsCache, moversCache, META, NAME_IDX, NUM_IDX, SET_TOP, SEAL_SETS, artistsIdx, IDX, setSizes, SETC, SIDX }; }
  GAME = b.g; PKM = GAME === 'pkm'; GI = GAMES[GAME]; SPORT_ON = GAME === 'sport'; noteJeu();
  DB = b.db; CARDS = b.cards; BYKEY = b.bykey; PRIX = b.prix; DUP_CM = b.dup; cmExtraN = b.extraN; hayAt = b.hayAt;
  const k = b.cache || {}; b.cache = null;
  artistsCache = k.artistsCache || null; moversCache = k.moversCache || null; META = k.META || null; metaLoading = false;
  NAME_IDX = k.NAME_IDX || null; NUM_IDX = k.NUM_IDX || null; SET_TOP = k.SET_TOP || null; SEAL_SETS = k.SEAL_SETS || null;
  artistsIdx = k.artistsIdx || null; IDX = k.IDX || null; setSizes = k.setSizes || null; SETC = k.SETC || new Map(); SIDX = k.SIDX || new Map();
  SET_OPEN = null; HPTS = null; cmCond = null; scanState = null; scanFile = null; shown = 60; showHidden = false; lastQueryKey = '';
  moversAll = { up: false, down: false, top: false };
  groupBy = GAME === 'pkm' || GAME === 'mtg' ? 'ill' : 'set';
  pitchForGame();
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
    fetch('data/cm_extra_images.json').then(r => r.ok ? r.json() : null).catch(() => null)]).then(async ([j, pp, xi]) => {
    if (!j || !j.items) { b.extra = false; return; }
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
    if (j.noms_en) for (const c of b.db.cards) { const ne = c.cm && !c.n.en && j.noms_en[c.cm]; if (ne) c.nEn = ne; }
    b.cache = null; // listes calculées sans ces cartes : à refaire
    // render(true) : la recherche en cours de frappe garde son champ
    if (GAME_MEM.get(GAME) === b) { cmExtraN = b.extraN; SET_TOP = null; setSizes = null; NAME_IDX = null; NUM_IDX = null; render(true);
      prepareHay(); fzWarm(); } // sans cela, la première recherche préparait d'un coup ces 36 000 cartes : écran figé plus d'une seconde (24/12/2026)
  }).catch(() => { b.extra = false; });
}

/* ---------- Prix et devise ---------- */
// Sans son taux (fichier des taux pas arrivé), on compte en euros : jamais un montant en euros avec le signe d'une autre monnaie (24/12/2026)
const userCur = () => { const c = S.currency !== 'auto' ? S.currency : (COUNTRY[S.country] || COUNTRY.FR).cur; return rate(c) ? c : 'EUR'; };
const sansCent = cur => cur === 'JPY' || cur === 'HUF' || cur === 'ISK'; // monnaies sans centimes
const fmtCache = {};
function money(v, cur, dec) {
  cur = cur || userCur();
  if (v == null || isNaN(v)) return '—';
  if (sansCent(cur)) dec = 0;
  else if (dec == null) dec = Math.abs(v) >= 1000 ? 0 : 2;
  const k = cur + dec;
  if (!fmtCache[k]) fmtCache[k] = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, minimumFractionDigits: dec, maximumFractionDigits: dec, currencyDisplay: 'narrowSymbol' });
  const t = fmtCache[k].format(v);
  return cur === 'RON' ? t.replace(/L$/, 'lei') : t; // le leu s'écrivait « 5 L » en français, en allemand et en espagnol
}
// Un total (valeur d'une collection) : arrondi à l'unité, 610 € et pas 610,28 € (modèle d'écran du 27/11/2026)
// money et moneyR écrivent un montant déjà dans la monnaie donnée ; un prix en euros passe d'abord par toUser() (ou par eur() et eurR())
const moneyR = (v, cur) => (v == null || isNaN(v) ? '—' : money(Math.round(v), cur, 0));
const curSym = () => money(0, null, 0).replace(/[\d\s.,-]/g, ''); // €, $, £, kr… à côté d'une case
const rate = cur => (RATES.rates || {})[cur];

// Convertit des euros (cote Cardmarket) dans la devise de l'utilisateur
// À partir de 10 (€, $…), sans centimes et arrondi à l'unité supérieure : 388 € et pas 387,93 € (Jérémie, 28/11/2026 :
// « illisible, on dirait que ça a été vendu pour 4k »). En dessous, les centimes restent : 2,49 € n'est pas 3 €.
function eur(v) {
  const cur = userCur(), r = rate(cur); if (v == null || isNaN(v)) return '—';
  const c = r ? cur : 'EUR', x = r ? v * r : v;
  return Math.abs(x) >= 10 ? money(Math.sign(x) * Math.ceil(Math.abs(x) - 1e-9), c, 0) : money(x, c);
}
const toUser = v => { const r = rate(userCur()); return v == null ? null : (r ? v * r : v); };
const fromUserToEur = v => { const r = rate(userCur()); return r ? v / r : v; };
// Un montant tapé garde sa monnaie (cur) : montré dans celle d'aujourd'hui, au centime près. Sans monnaie notée : celle du moment.
const saisi = (v, cur) => {
  if (v == null || !cur || cur === userCur()) return v;
  const k = sansCent(userCur()) ? 1 : 100; return Math.round(toUser(curToEur(v, cur)) * k) / k;
};
const wishMax = x => saisi(x.max, x.cur); // prix max d'une envie
// Montants ronds écrits en euros (5, 20, 50…) : × 1 en dollars, livres et francs suisses, × 10 en couronnes suédoises, × 500 en forints
// (« AR et SIR à moins de 5 Ft » ne trouvait aucune carte, 24/12/2026)
let ECH = [0, 1];
const echDevise = () => {
  const r = rate(userCur()) || 1; if (ECH[0] === r) return ECH[1];
  const x = Math.log10(r), n = 10 ** Math.floor(x), loin = k => Math.abs(Math.log10(k) - x);
  ECH = [r, +[n, 2 * n, 5 * n, 10 * n].reduce((a, b) => (loin(b) < loin(a) ? b : a)).toPrecision(1)]; return ECH[1];
};
const eurNote = v => userCur() === 'EUR' || !rate(userCur()) ? '' : (v >= 10 ? money(Math.ceil(v - 1e-9), 'EUR', 0) : money(v, 'EUR')) + ' sur Cardmarket';
const pf = (c, f) => (c.p ? c.p[DB.priceFields.indexOf(f)] : null);

/* <cote> Cote CallIt! : une seule règle pour toute l'appli, la même que cote_mesures() dans outils/releve_prix.py
   (outils/test_cote.py vérifie que les deux donnent les mêmes résultats, et mesure la règle sur les archives).
   Prix retenu : la plus basse des moyennes de vente sur 7 et 30 jours, jamais sous l'offre la moins chère.
   Mesuré le 25/11/2026 sur 4 369 cartes vendues entre le 23 et le 25/11 : elle tombe plus près de la vente suivante
   que la « tendance » de Cardmarket (erreur médiane 21 % contre 25 %), parce qu'une vente isolée très chère ne la fait pas monter. */
const COTE = { ARTEFACT: 0.02, ACCORD: 1.25, ECART: 2, TOLERANCE: 0.5, BAS: [5, 10], BAS_10: [3, 5], FOURCHETTE: [[0.5, 1.75], [0.65, 1.4], [0.75, 1.25]], RANG: { moy: 3, tendance: 2, bas: 1 } };
// Cote d'un jeu de mesures : { v, lo, hi, conf (0 faible, 1 moyenne, 2 bonne), src } ou null
function coteDe(low, trend, a1, a7, a30) {
  const P = v => (typeof v === 'number' && v > 0 ? v : null);
  low = P(low); trend = P(trend); a1 = P(a1); a7 = P(a7); a30 = P(a30);
  const moy = [a1, a7, a30].filter(x => x);
  let v, src;
  if (a7 && a30) { v = Math.min(a7, a30); src = 'moy'; if (low && low > v) v = Math.min(low, Math.max(a7, a30)); } // jamais sous l'offre la moins chère, tant que les ventes récentes vont jusque-là
  else if (a7 || a30) { v = a7 || a30; src = 'moy'; }
  else if (a1) { v = a1; src = 'moy'; }
  else if (trend && trend > COTE.ARTEFACT) { v = trend; src = 'tendance'; } // 0,02 : ce que Cardmarket affiche quand il ne calcule pas de tendance
  else if (low) { v = low; src = 'bas'; }
  else return null;
  // Trois doutes, notés 0 (aucun), 1 ou 2 : la confiance suit le plus fort
  let ventes = 2, offres = 0, cher = 0;
  if (moy.length >= 2) { const mx = Math.max(...moy), mn = Math.min(...moy), e = mx / mn; ventes = e < COTE.ACCORD || mx - mn < COTE.TOLERANCE ? 0 : e < COTE.ECART ? 1 : 2; } // les dernières ventes ne sont pas au même prix
  if (low && v >= 1) { // des offres nettement en dessous de la cote (cartes abîmées, autres langues)
    const r = v / low, [moyen, faible] = v >= 10 ? COTE.BAS_10 : COTE.BAS;
    offres = r < moyen ? 0 : r < faible ? 1 : 2;
    if (ventes === 1 && r < COTE.ECART) ventes = 0; // ventes un peu dispersées, mais rien en vente à moitié prix : la cote tient
  }
  if (low && low - v >= COTE.TOLERANCE) { const r = low / v; cher = r < COTE.ACCORD ? 0 : r < COTE.ECART ? 1 : 2; } // plus rien en vente à ce prix : les offres commencent au-dessus
  const conf = 2 - Math.max(ventes, offres, cher), [bas, haut] = COTE.FOURCHETTE[conf]; // fourchette : la vente suivante y tombe 3 fois sur 4
  return { v, lo: Math.min(v * bas, ...moy), hi: Math.max(v * haut, ...moy), conf, src };
}
// Cote d'un produit : ses mesures normales, sauf si seules les mesures holo ou reverse disent mieux
function coteProduit(normal, holo) {
  const n = coteDe(...normal), h = coteDe(...holo);
  if (n && (!h || COTE.RANG[n.src] >= COTE.RANG[h.src])) return n;
  if (h) { h.holo = true; return h; }
  return n;
}
/* </cote> */
// Mesures holo ou reverse d'une carte : elles sont dans le relevé du jour (la base ne garde que la tendance)
function holoM(c) {
  const src = c.x ? PRIX_PLUS : PRIX, g = f => (src && c.cm ? src.get(c.cm, f) : null);
  return [g('lowHolo'), pf(c, 'trendHolo'), g('avg1Holo'), g('avg7Holo'), g('avg30Holo')];
}
let DUP_CM = new Set(); // liens Cardmarket qui servent à plusieurs cartes : leur prix est à confirmer
// Cote d'une carte Pokémon : { v, lo, hi, conf, src, holo, m (mesures retenues : bas, tendance, hier, 7 j, 30 j),
// d (moyenne 7 j contre moyenne 30 j), dup } ou null
function quoteFill(q, m, c) {
  q.m = m; q.d = m[3] > 0 && m[4] > 0 ? m[3] / m[4] - 1 : null;
  // Évolution de la cote sur 30 jours : la cote du jour comparée au prix moyen vendu sur 30 jours, le premier point de la courbe
  // « 1 mois ». C'est le seul « x % sur 30 jours » affiché à côté d'une cote (fiche, « Ça bouge », listes, collection) (28/11/2026).
  // q.d (ventes 7 j contre 30 j) ne sert plus qu'aux phrases qui parlent des ventes.
  q.dc = q.src === 'moy' && m[4] > 0 ? q.v / m[4] - 1 : null;
  if (c.cm && DUP_CM.has(c.cm)) { q.dup = true; q.conf = 0; q.lo = Math.min(q.lo, q.v * COTE.FOURCHETTE[0][0]); q.hi = Math.max(q.hi, q.v * COTE.FOURCHETTE[0][1]); }
  return q;
}
function quote(c) {
  if (c._q !== undefined) return c._q;
  let q = null;
  if (c.p && PKM) {
    const n = [pf(c, 'low'), pf(c, 'trend'), pf(c, 'avg1'), pf(c, 'avg7'), pf(c, 'avg30')], h = holoM(c);
    q = coteProduit(n, h);
    if (q) quoteFill(q, q.holo ? h : n, c);
  }
  return (c._q = q);
}
// Cote de la version holo ou reverse, quand la carte a aussi une version normale
function quoteHolo(c) {
  if (c._qh !== undefined) return c._qh;
  // Les reverses n'existent pas avant la Legendary Collection (mai 2002) : sur ces cartes, les mesures « holo »
  // de Cardmarket sont des annonces mal rangées (ex. Raichu Fossile holo : 17 € « reverse » contre 41 € normal). On ne les montre pas.
  if (PKM && c.set && c.set.reg === 'en' && (c.set.date || '9') < '2002-05-24') return (c._qh = null);
  const q = PKM && c.p ? quote(c) : null, h = q && !q.holo ? holoM(c) : null, x = h ? coteDe(...h) : null;
  if (x) x.holo = true;
  return (c._qh = x ? quoteFill(x, h, c) : null);
}
// Pourquoi la confiance n'est pas bonne (clé de COTE_POURQUOI), '' si elle l'est : le doute le plus fort de coteDe()
function coteWhy(q) {
  if (q.dup) return 'dup';
  if (q.src !== 'moy') return q.src;
  if (q.conf === 2) return '';
  const [low, , a1, a7, a30] = q.m, moy = [a1, a7, a30].filter(x => x > 0), doute = 2 - q.conf;
  if (moy.length < 2) return 'peu';
  if (low > 0 && low - q.v >= COTE.TOLERANCE && low / q.v >= (doute === 2 ? COTE.ECART : COTE.ACCORD)) return 'cher';
  const mx = Math.max(...moy), mn = Math.min(...moy), e = mx - mn < COTE.TOLERANCE ? 1 : mx / mn;
  let ventes = e < COTE.ACCORD ? 0 : e < COTE.ECART ? 1 : 2;
  if (ventes === 1 && low > 0 && q.v >= 1 && q.v / low < COTE.ECART) ventes = 0;
  return ventes === doute ? (doute === 2 ? 'ecart' : 'varie') : 'offres';
}
const COTE_POURQUOI = {
  dup: 'Prix à confirmer : cette cote est peut-être celle d’une autre version de la carte.',
  bas: 'Pas de vente récente : c’est le prix de l’offre la moins chère.',
  tendance: 'Pas de vente récente : c’est la tendance donnée par Cardmarket.',
  peu: 'Très peu de ventes récentes.',
  ecart: 'Les dernières ventes vont du simple au double, ou plus : l’état et la langue comptent beaucoup.',
  varie: 'Les dernières ventes ne sont pas toutes au même prix : l’état et la langue comptent.',
  offres: 'Des cartes sont en vente bien moins cher, souvent abîmées ou dans une autre langue.',
  cher: 'Les cartes en vente sont plus chères que les dernières ventes.'
};
// Toutes les raisons d'une confiance moyenne ou faible, avec les chiffres (fiche carte) : les mêmes doutes que coteDe(),
// du plus fort au plus faible. Chaque phrase dit ce qui a été comparé.
function coteWhyAll(q) {
  const one = coteWhy(q); if (!one) return [];
  if (q.dup || q.src !== 'moy') return [COTE_POURQUOI[one]];
  const [low, , a1, a7, a30] = q.m, moy = [['hier', a1], ['moyenne 7 jours', a7], ['moyenne 30 jours', a30]].filter(x => x[1] > 0);
  if (moy.length < 2) return [COTE_POURQUOI.peu];
  const out = [], mx = moy.reduce((a, b) => (b[1] > a[1] ? b : a)), mn = moy.reduce((a, b) => (b[1] < a[1] ? b : a));
  const e = mx[1] - mn[1] < COTE.TOLERANCE ? 1 : mx[1] / mn[1];
  let ventes = e < COTE.ACCORD ? 0 : e < COTE.ECART ? 1 : 2, offres = 0, cher = 0;
  if (low > 0 && q.v >= 1) { const r = q.v / low, [moyen, faible] = q.v >= 10 ? COTE.BAS_10 : COTE.BAS; offres = r < moyen ? 0 : r < faible ? 1 : 2; if (ventes === 1 && r < COTE.ECART) ventes = 0; }
  if (low > 0 && low - q.v >= COTE.TOLERANCE) { const r = low / q.v; cher = r < COTE.ACCORD ? 0 : r < COTE.ECART ? 1 : 2; }
  if (cher) out.push([cher, F('Les vendeurs demandent au moins {0}, soit {1} fois ce que les acheteurs ont payé ces derniers jours : la cote suit les ventes, pas les prix demandés.', eur(low), (Math.floor(low / q.v * 10) / 10).toLocaleString(LOCALE))]);
  if (ventes) out.push([ventes, F(ventes === 2 ? 'Les ventes récentes vont de {0} ({1}) à {2} ({3}) : du simple au double ou plus, l’état et la langue comptent beaucoup.' : 'Les ventes récentes vont de {0} ({1}) à {2} ({3}) : l’état et la langue comptent.', eur(mn[1]), tr(mn[0]), eur(mx[1]), tr(mx[0]))]);
  if (offres) out.push([offres, F('Des cartes sont en vente dès {0}, bien sous la cote : souvent abîmées ou dans une autre langue.', eur(low))]);
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
// La cote est-elle la moyenne des ventes des 7 derniers jours ? (sinon elle garde la moyenne du mois, ou l'offre la moins chère)
const coteSuit7j = q => !!(q && q.m && q.m[3] > 0 && Math.abs(q.v - q.m[3]) < 0.005);
// Pourquoi la cote ne suit pas les ventes de la semaine : une phrase avec les chiffres, '' quand elle les suit
function coteFixe(q) {
  if (!q || q.src !== 'moy' || coteSuit7j(q)) return '';
  const [low, , , a7, a30] = q.m;
  if (low > 0 && Math.abs(q.v - low) < 0.005 && a30 > 0 && low > Math.min(a7 || a30, a30))
    return F('La cote reste à {0} : c’est l’offre la moins chère sur {1}, et les acheteurs ont payé moins en moyenne sur le mois ({2}). Elle bougera quand cette offre changera, ou quand les ventes du mois passeront au-dessus.', eurC(q.v), SRC(), eur(a30));
  if (a30 > 0 && a7 > a30 && Math.abs(q.v - a30) < 0.005)
    return F('La cote garde la moyenne des ventes du mois ({0}) : les ventes des 7 derniers jours sont plus hautes ({1}), elle ne suit une hausse qu’une fois installée.', eur(a30), eur(a7));
  return '';
}
// Prix d'une carte : la cote CallIt! pour Pokémon ; pour les autres jeux, la tendance, sinon le prix bas
// Autres jeux : tendance des ventes, sinon tendance en brillante (cartes qui n'existent qu'en brillante), sinon l'offre la moins chère
const price = c => (!c.p ? null : PKM ? (quote(c) ? quote(c).v : null) : (c.p[1] != null ? c.p[1] : c.p[3] != null ? c.p[3] : c.p[0]));
// Prix tiré de ventes (pas une simple offre) : seul compté pour classer les illustrateurs, une offre isolée peut être à 1 000 000 €
const venteP = c => (!c.p ? 0 : PKM ? price(c) || 0 : (c.p[1] != null ? c.p[1] : c.p[3] != null ? c.p[3] : 0));
// Une cote s'affiche arrondie : 395 €, 48 €, 3,30 € (les centimes d'une cote n'ont pas de sens)
const roundP = v => { const a = Math.abs(v), st = a < 1 ? 0.01 : a < 10 ? 0.1 : a < 100 ? 1 : a < 1000 ? 5 : a < 10000 ? 50 : 500; return Math.round(v / st) * st; };
function eurR(v) { if (v == null) return '—'; const cur = userCur(), r = rate(cur), x = roundP(r ? v * r : v); return money(x, r ? cur : 'EUR', Math.abs(x) >= 10 ? 0 : 2); }
// Cote d'une carte, arrondie pour Pokémon (les autres jeux gardent le prix exact de leur source)
const eurC = v => (PKM ? eurR(v) : eur(v));
const CONF_MOT = ['Faible', 'Moyenne', 'Bonne'];
// 1re, 2e… / 1st, 2nd… / 1., 2. / 1.º : suffixe de rang dans la langue de l'appli
const ordSuffix = n => UI === 'fr' ? (n === 1 ? 're' : 'e') : UI === 'en' ? ([, 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10] || 'th') : UI === 'de' ? '.' : 'º';
const confDot = q => `<i class="cdot c${q.conf}"></i>`;
/* Prix sur la fiche d'une carte Pokémon : cote arrondie, fourchette, confiance, puis les mesures du guide Cardmarket */
function coteSection(c, inTab) {
  const q = quote(c), [low, trend, a1, a7, a30] = q.m, why = coteWhy(q), qh = quoteHolo(c), r = setRank(c);
  const ventes = q.src === 'moy', gros = ventes && q.v >= 1; // sans vente récente, ou en dessous d'un euro (on parle de centimes) : ni fourchette ni évolution
  const d = gros && q.dc != null ? Math.round(q.dc * 100) : null; // même chiffre que la courbe « 1 mois » (cote contre prix moyen vendu 30 j)
  const steps = [['Moy. 30 j', a30], ['Moy. 7 j', a7], ['Hier', a1], ['Tendance', trend > COTE.ARTEFACT ? trend : 0]].filter(x => x[1] > 0);
  const pick = steps.findIndex(x => x[1] === q.v);
  const line = (lab, val) => `<div class="cs-line"><span>${lab}</span><b class="num">${val}</b></div>`;
  const etats = [['MT · NM', 'NM'], ['EX', 'EX'], ['GD', 'GD'], ['LP', 'LP'], ['PL', 'PL'], ['PO', 'PO']];
  if (inTab) return `<div class="sect"><h2 class="h2">${tr('Détail de la cote')}</h2></div>
  <div class="pad"><div class="panel cs-bloc">
    <div class="cs-tete">${gros ? `<div><div class="sub">${tr('La plupart des ventes')}</div><div class="cs-four num">${F('{0} à {1}', eurR(q.lo), eurR(q.hi))}</div></div>` : `<div><div class="sub">${tr('Cote')}</div><div class="cs-four num">${eurR(q.v)}</div></div>`}<span class="cs-pill c${q.conf}">${confDot(q)}${F('Confiance {0}', tr(CONF_MOT[q.conf]).toLowerCase())}</span></div>
    ${why ? (w => `<div class="cs-why c${q.conf}"><b>${F('Pourquoi une confiance {0} :', tr(CONF_MOT[q.conf]).toLowerCase())}</b>${w.length > 1 ? `<ul>${w.map(x => `<li>${x}</li>`).join('')}</ul>` : ' ' + w[0]}</div>`)(coteWhyAll(q)) : ''}
    <div class="cs-lines">
      ${low > 0 ? line('Offre la moins chère', eur(low)) : ''}
      ${q.holo ? '' : qh ? line('Version reverse / holo', eurR(qh.v)) : ''}
      ${r && r.of >= 5 ? line(`${tr('Rang dans le set')} <span class="sub">${F('sur {0}', r.of)}</span>`, `${r.rank}<sup>${ordSuffix(r.rank)}</sup>`) : ''}
    </div>
    <p class="hist-note">${q.holo ? tr('Cote de la version holo ou reverse, la seule vendue.') + ' ' : ''}${eurNote(q.v) ? `${eurNote(q.v)} · ${RATES.approx ? tr('taux approximatif') : F('taux BCE du {0}', fdate(RATES.date))}. ` : ''}${ventes ? tr('Cote calculée sur les ventes Cardmarket des 7 et 30 derniers jours, toutes langues et tous états.') + ' ' : ''}${F('Guide de prix Cardmarket du {0}.', fdate(priceDate()))}</p>
  </div></div>`;
  return `${inTab ? `<div class="sect between"><h2 class="h2">${tr('Détail de la cote')}</h2><span class="sub">${tr('Cardmarket, toutes langues')}</span></div>` : `<div class="sect between"><h2 class="h2">Prix</h2><span class="sub">Cardmarket, toutes langues</span></div>`}
  <div class="pad stack">
    <div class="cs-top">
      ${inTab && gros ? `<div class="cs-cote"><div class="lab">${tr('La plupart des ventes')}</div><div class="cs-v cs-v2 num">${F('{0} à {1}', eurR(q.lo), eurR(q.hi))}</div></div>` : `<div class="cs-cote"><div class="lab">Cote</div><div class="cs-v num">${eurR(q.v)}</div>${gros ? `<div class="cs-rg num">${F('La plupart des ventes : {0} à {1}', `<b>${eurR(q.lo)}</b>`, `<b>${eurR(q.hi)}</b>`)}</div>` : ''}</div>`}
      <div class="cs-side">
        <div><div class="lab">Confiance</div><span class="cs-pill c${q.conf}">${confDot(q)}${CONF_MOT[q.conf]}</span></div>
        ${inTab ? '' : `<div><div class="lab">Sur 30 jours</div><b class="num cs-d ${!d ? '' : d > 0 ? 'gain' : 'loss'}">${d == null ? '—' : (d > 0 ? '▲ +' : d < 0 ? '▼ ' : '') + d + ' %'}</b>${d != null && q.conf === 0 ? `<div class="small">${tr('à confirmer')}</div>` : ''}</div>`}
      </div>
    </div>
    ${why ? (w => `<div class="cs-why c${q.conf}"><b>${F('Pourquoi une confiance {0} :', tr(CONF_MOT[q.conf]).toLowerCase())}</b>${w.length > 1 ? `<ul>${w.map(x => `<li>${x}</li>`).join('')}</ul>` : ' ' + w[0]}</div>`)(coteWhyAll(q)) : ''}
    <div class="panel stack" style="gap:10px">
      <div class="cs-lines">
        ${low > 0 ? line('Offre la moins chère', eur(low)) : ''}
        ${q.holo ? '' : qh ? line('Version reverse / holo', eurR(qh.v)) : ''}
        ${r && r.of >= 5 ? line(`${tr('Rang dans le set')} <span class="small">${F('par prix, sur {0} cartes', r.of)}</span>`, `${r.rank}<sup>${ordSuffix(r.rank)}</sup>`) : ''}
      </div>
      ${q.holo ? '<div class="small">Cote de la version holo ou reverse, la seule vendue.</div>' : ''}
      ${eurNote(q.v) ? `<div class="small">${eurNote(q.v)} · ${RATES.approx ? tr('taux approximatif') : F('taux BCE du {0}', fdate(RATES.date))}</div>` : ''}
      <div class="small">${ventes ? tr('Cote calculée sur les ventes Cardmarket des 7 et 30 derniers jours, toutes langues et tous états.') + ' ' : ''}${F('Guide de prix Cardmarket du {0}.', fdate(priceDate()))}</div></div>
  </div>`;
}

/* ---------- Noms et libellés ---------- */
// Pokémon que la base nomme par une de leurs formes ou par un duo
const ESP_FORMES = { 892: ['Urshifu', 'Wulaosu'], 898: ['Calyrex', 'Coronospa'], 901: ['Ursaluna', 'Ursaluna'], 903: ['Sneasler', 'Snieboss'], 980: ['Clodsire', 'Suelord'], 1017: ['Ogerpon', 'Ogerpon'] }; // anglais (aussi italien, espagnol), allemand
const ESP_FR = { 799: 'Engloutyran', 800: 'Necrozma', 892: 'Shifours', 898: 'Sylveroy', 901: 'Ursaking', 903: 'Farfurex', 980: 'Terraiste', 1017: 'Ogerpon' };
const NL_FORME_REG = /^(?:Alolan|Galarian|Hisuian|Paldean) /; // une forme régionale ne donne le nom de l'espèce que faute de mieux
const espNet = t => t.replace(/(?:[-\s](?:ex|EX|GX|V|VMAX|V-ASTRO|VSTAR|V ASTRO))$/, '');
// Carte asiatique : le nom de l'espèce dans la langue l, avec son suffixe (ex, V, VMAX, GX…)
function nomEspece(c, l) {
  const n = c.n, nom = n.ja || Object.values(n)[0] || '';
  // Seulement les vrais suffixes : un nom anglais collé (« Psyduck ») ne doit pas donner « Psykokwak Psyduck »
  const m = nom.match(/(?:^|[^A-Za-z])([XY]?(?:ex|Ex)|EX|GX|V|VMAX|VSTAR|V-UNION|LEGEND|BREAK|LV\.X|Prime)$/);
  const sfx = !m ? '' : /^[XY]?(ex|Ex)$/.test(m[1]) ? (m[1].length > 2 ? ' ' + m[1][0] : '') + '-ex' : ' ' + m[1]; // « Dracaufeu X-ex »
  return nlRegional(c.dex, nom, sfx, l) || speciesName(c.dex, l) + sfx;
}
function cardName(c, lang) {
  const n = c.n;
  // Carte asiatique sans nom dans ta langue : nom français de l'espèce + suffixe (ex, V, VMAX, GX…)
  if (!lang && c.set.reg === 'ja' && !n[S.nameLang] && !n.fr && !n.en && c.dex && DB.species[c.dex]) {
    return nomEspece(c, S.nameLang);
  }
  if (!lang) { const t = nomLocal(c); if (t) return t; }
  const order = [lang || S.nameLang, ...(UI === 'fr' ? ['fr', 'en'] : ['en', 'fr']), 'ja', ...Object.keys(n)];
  for (const l of order) if (n[l]) return n[l];
  return '?';
}
const speciesFr = c => (c.dex && DB.species[c.dex]) || '';
// Nom de l'espèce dans la langue des noms de cartes (DB.species est en français) : le nom le plus fréquent
// des cartes de ce n° de Pokédex dans cette langue (« Mudkip » et pas « Gobou » en anglais)
const SPL = new Map(); // une liste par langue
function speciesName(dex, l = S.nameLang || 'fr') {
  if (!dex) return '';
  if (l === 'fr' || !PKM) return DB.species[dex] || '';
  if (ESP_FORMES[dex] && NL_LANGS.has(l)) return ESP_FORMES[dex][l === 'de' ? 1 : 0];
  if (!SPL.has(l)) {
    const cnt = new Map();
    for (const c of CARDS) { const v = c.dex && c.n && c.n[l]; if (!v) continue; const m = cnt.get(c.dex) || cnt.set(c.dex, new Map()).get(c.dex); const w = espNet(v); m.set(w, (m.get(w) || 0) + (NL_FORME_REG.test(c.n.en || '') ? 0.01 : 1)); }
    const best = new Map();
    for (const [d, m] of cnt) { let b = '', n = 0; for (const [v, k] of m) if (k > n || (k === n && v.length < b.length)) { b = v; n = k; } best.set(d, b); }
    SPL.set(l, best);
  }
  return SPL.get(l).get(+dex) || SPL.get(l).get(String(dex)) || DB.species[dex] || '';
}
/* Carte sans nom dans ta langue (23/12/2026). Dans l'ordre :
   - nom anglais (promos japonaises « Dragonite » 018/T, fiches Cardmarket) : le nom que les autres cartes du même nom anglais ont
     dans ta langue (« Dracolosse »), sinon l'espèce dans la même tournure (« Dark Ivysaur » → « Herbizarre obscur ») ;
   - nom japonais, chinois, thaï ou indonésien seulement (« 伊布 », « ハイパーボール ») : le nom des autres cartes qui portent ce même
     nom, sinon le Pokémon et son suffixe (« 皮卡丘V » → « Pikachu V »).
   Rien de sûr : null, le nom d'origine reste. */
const NL_LANGS = new Set(['fr', 'en', 'de', 'it', 'es']), NL_ASIE = ['ja', 'zh-tw', 'zh-cn', 'th', 'id', 'ko'];
const NL_FORME = /^(?:Dark \{\}|[^{}]+'s \{\}(?: ex)?|\{\}(?:-EX| ex| ☆| δ| G| C| GL))$/;
// Tournures jamais sorties en français (promos des films, PokéPark, champions sans carte Dresseur) ; les autres viennent du nom du Dresseur
const NL_POSS = { "Brock": 'de Pierre', "Lt. Surge": 'de Major Bob', "Sabrina": 'de Morgane', "Koga": 'de Koga', "Blaine": "d'Auguste", "Giovanni": 'de Giovanni',
  "May": 'de Flora', "PokéPark": 'du PokéPark', "Rota": 'de Rota', "Samiya": 'de Samiya', "LaRousse": 'de LaRousse', "Bruno": "d'Aldo", "Falkner": "d'Albert", "Whitney": 'de Blanche',
  "Bugsy": "d'Hector", "Morty": 'de Mortimer', "Chuck": 'de Chuck', "Jasmine": 'de Jasmine', "Pryce": 'de Frédo', "Clair": 'de Sandra', "Janine": 'de Jeannine', "Will": 'de Clément', "Karen": 'de Marion' };
const NL_NIV = /\s+(?:Niv\.|LV\.)\s*(\d+)$/i;
const nlNet = t => t.replace(/’/g, "'").replace(NL_NIV, '').trim();
const nlPlus = (m, k, v) => { const a = m.get(k) || m.set(k, new Map()).get(k); a.set(v, (a.get(v) || 0) + 1); };
const nlMeilleurs = m => { const r = new Map(); for (const [k, a] of m) { let b = '', n = 0; for (const [v, x] of a) if (x > n) { b = v; n = x; } r.set(k, b); } return r; };
const NLT = new Map(); // une table par langue
function nlTable(l) {
  const deja = NLT.get(l);
  if (deja && deja.db === DB) { // les cartes hors base ne changent pas ces tables, seulement les noms déjà cherchés
    if (deja.x !== cmExtraN) Object.assign(deja, { x: cmExtraN, vus: new Map(), asie: null });
    return deja;
  }
  const exact = new Map(), enDex = new Map(), formes = new Map();
  for (const c of DB.cards) {
    const e = c.n.en, t = c.n[l]; if (!e || !latin(e)) continue;
    if (t && latin(t)) nlPlus(exact, nlNet(e), nlNet(t)); if (c.dex) nlPlus(enDex, c.dex, espNet(nlNet(e)));
  }
  const noms = nlMeilleurs(exact), especes = nlMeilleurs(enDex); // nom anglais → nom local ; n° de Pokédex → nom anglais de l'espèce
  for (const c of DB.cards) {
    const a = c.dex && c.n.en && c.n[l] && especes.get(c.dex), b = a && noms.get(a); if (!b) continue;
    const e = nlNet(c.n.en), t = nlNet(c.n[l]); if (e === a || !e.includes(a) || !t.includes(b)) continue;
    const f = e.replace(a, '{}'); if (NL_FORME.test(f)) nlPlus(formes, f, t.replace(b, '{}'));
  }
  const T = { l, db: DB, x: cmExtraN, noms, especes, dexDe: new Map([...especes].map(([d, e]) => [e, d])), formes: nlMeilleurs(formes), vus: new Map(), asie: null };
  NLT.set(l, T); return T;
}
// Nom anglais → nom dans ta langue (null si rien de sûr)
function nlDepuisEn(T, nom) {
  let e = nlNet(nom), direct = T.noms.get(e); if (direct) return direct;
  // Écritures de Cardmarket : « MDiancie EX », « Reshiram EX », « Gloom δ Delta Species », « Regice Gold Star », « Heliolisk (Theme Deck) »
  const par = / \((?!Snap)[^()]+\)$/.exec(e); if (par) { const t = nlDepuisEn(T, e.slice(0, par.index)); return t ? t + par[0] : null; }
  e = e.replace(/^M(?=[A-Z][a-z])/, 'M '); direct = T.noms.get(e); if (direct) return direct;
  e = e.replace(' Gold Star', ' ☆').replace(' Delta Species', '').replace(/ EX$/, '-EX');
  direct = T.noms.get(e); if (direct) return direct;
  // Le Pokémon dans le nom : la plus longue suite de mots qui est un nom d'espèce
  const m = e.replace(/-EX$/, ' -EX').split(' ');
  for (let n = Math.min(3, m.length); n; n--) for (let i = 0; i + n <= m.length; i++) {
    const a = m.slice(i, i + n).join(' '); if (!T.dexDe.has(a)) continue;
    const b = T.noms.get(a), f = e.replace(a, '{}'); if (!b) return null;
    const t = T.formes.get(f); if (t && t !== '{}') return t.replace('{}', b);
    if (/^\{\} ex δ$/.test(f)) return b + ' ex δ';
    if (/^\{\} (?:LV\.X|\(Snap\))$/.test(f)) return f.replace('{}', b);
    const p = T.l === 'fr' && f.endsWith(' {}') && f.slice(-5, -3) === "'s" && NL_POSS[f.slice(0, -5)];
    return p ? b + ' ' + p : null;
  }
  return null;
}
// Forme régionale lue dans un nom asiatique (« ガラル ジグザグマ », « 伽勒爾 喵喵 ») : « Zigzaton de Galar », pas « Zigzaton »
const NL_REGIONS = [[/^(?:アローラ|阿羅拉|阿罗拉|อโลลา)\s*/, 'Alolan'], [/^(?:ガラル|伽勒爾|伽勒尔|กาลาร์)\s*/, 'Galarian'], [/^(?:ヒスイ|洗翠|ฮิซุย)\s*/, 'Hisuian'], [/^(?:パルデア|帕底亞|帕底亚|พัลเดีย)\s*/, 'Paldean']];
function nlRegional(dex, nom, sfx, l) {
  const reg = NL_REGIONS.find(x => x[0].test(nom || '')); if (!reg || !NL_LANGS.has(l)) return '';
  const T = nlTable(l), a = T.especes.get(dex); if (!a) return '';
  const e = reg[1] + ' ' + a.replace(/^(?:Alolan|Galarian|Hisuian|Paldean) /, ''); if (T.l === 'en') return e + sfx;
  const t = nlDepuisEn(T, e + sfx.replace('-ex', ' ex')); if (t) return t;
  const b = nlDepuisEn(T, e); return b ? b + sfx : '';
}
// Noms asiatiques → nom dans ta langue, fait seulement à la première carte qui en a besoin
function nlAsie(T) {
  if (T.asie) return T.asie;
  const m = new Map(), dex = new Map();
  const cles = c => NL_ASIE.filter(a => c.n[a]).map(a => a + ':' + c.n[a]);
  for (const c of DB.cards) {
    const k = cles(c); if (!k.length) continue;
    if (c.dex) for (const a of NL_ASIE) if (c.n[a]) nlPlus(dex, a + ':' + ebSuffixe(c.n[a]), c.dex);
    const e = c.n.en || c.nEn, v = c.n[T.l] || (e && (nlDepuisEn(T, e) || (latin(e) ? e : '')));
    if (v && latin(v)) k.forEach(x => nlPlus(m, x, v));
  }
  // Le nom chinois, thaï ou indonésien d'une ligne est parfois celui d'une autre carte (même numéro, autre tirage) : il faut
  // deux cartes d'accord et une nette majorité (« 卡蒂狗 », Caninos, donnait « Multi Exp »). Le nom japonais est toujours celui de la carte.
  const surs = (m, min) => { const r = new Map(); for (const [k, a] of m) { let b = '', n = 0, tot = 0; for (const [v, x] of a) { tot += x; if (x > n) { b = v; n = x; } } if (k.startsWith('ja:') || (n >= min && n / tot >= 0.6)) r.set(k, b); } return r; };
  return (T.asie = { noms: surs(m, 2), dex: surs(dex, 2) });
}
// En tâche de fond : la prochaine table de noms qui manque, une par tranche (24/12/2026, à la suite elles figeaient un téléphone lent) ; faux : tout est prêt
function nlEtape() {
  for (const l of [S.nameLang, 'en']) {
    if (!NL_LANGS.has(l)) continue;
    const T = NLT.get(l); if (!T || T.db !== DB) return nlTable(l);
    if (T.x !== cmExtraN || !T.asie) return nlAsie(nlTable(l));
  }
  return false;
}
function nlCherche(T, c) {
  const e = c.n.en || c.nEn;
  if (e) { // « (Lv.15) » des fiches Cardmarket gardé
    if (T.l === 'en') return c.n.en ? null : e;
    const t = nlDepuisEn(T, e), niv = c.x && NL_NIV.exec(e); if (t) return t + (niv ? (T.l === 'fr' ? ' Niv. ' + niv[1] : ' Lv.' + niv[1]) : '');
    return c.n.en ? null : e;
  }
  const A = nlAsie(T);
  for (const a of NL_ASIE) { const v = c.n[a] && A.noms.get(a + ':' + c.n[a]); if (v) return v; }
  for (const a of NL_ASIE) {
    const v = c.n[a]; if (!v) continue;
    if (latin(v)) { const t = T.l === 'en' ? (T.dexDe.has(ebSuffixe(v)) ? v : '') : nlDepuisEn(T, v); if (t) return t; } // l'indonésien garde les noms anglais
    const s = ebSuffixe(v), d = A.dex.get(a + ':' + s) || (latin(s) && T.dexDe.get(s)); if (!d) continue;
    const suf = v.slice(s.length).trim().replace(/^-/, ''), sfx = !suf ? '' : suf === 'ex' ? '-ex' : ' ' + suf, nom = speciesName(d, T.l); if (nom) return nlRegional(d, v, sfx, T.l) || nom + sfx;
  }
  return null;
}
function nomLocal(c, l = S.nameLang) {
  if (!PKM || !NL_LANGS.has(l) || c.n[l]) return null;
  const T = nlTable(l); let r = T.vus.get(c);
  if (r === undefined) T.vus.set(c, r = nlCherche(T, c));
  return r;
}
// Les autres noms de la carte, pour la retrouver ailleurs : celui écrit dessus (« カイリュー ») et l'anglais (« Dragonite »),
// sans répéter celui qui est déjà affiché (Jérémie, 24/12/2026)
function autresNoms(c, montre) {
  if (!PKM) return [];
  const e = c.n.en || c.nEn, asie = NL_ASIE.map(a => c.n[a]).filter(v => v && !latin(v));
  const en = e && latin(e) ? e : nomLocal(c, 'en') || (c.dex && c.set.reg === 'ja' ? nomEspece(c, 'en') : '');
  let orig = asie[0] || '';
  // Promo japonaise rangée sous son nom anglais : le nom japonais du Pokémon, si la carte ne porte que lui
  if (!orig && c.set.reg === 'ja' && c.dex && e && nlTable('en').especes.get(c.dex) === nlNet(e)) orig = nlJaponais(c.dex);
  const vus = new Set([norm(montre)]);
  return [orig, en].filter(v => { const k = v && norm(v); return k && !vus.has(k) && vus.add(k); });
}
let NLJ = null;
function nlJaponais(dex) {
  if (!NLJ || NLJ.db !== DB) {
    const m = new Map(); for (const c of DB.cards) if (c.dex && c.n.ja && !latin(c.n.ja) && !NL_REGIONS.some(x => x[0].test(c.n.ja))) nlPlus(m, c.dex, ebSuffixe(c.n.ja));
    NLJ = { db: DB, m: nlMeilleurs(m) };
  }
  return NLJ.m.get(dex) || '';
}
// Pour chercher la carte chez les vendeurs : son nom imprimé (« Dragonite 018/T »), jamais le nom repris d'une autre carte
const nomVente = (c, l) => cardName(c, l || (nomLocal(c) ? S.nameLang : undefined));
const latin = t => t && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/.test(t);
/* Set japonais récent sans nom français ni anglais : le code imprimé en bas à gauche de la carte (« M2a », « SV2a », « S12a »)
   plutôt que le nom japonais (Jérémie, 11/12/2026 : « si c'est écrit M2a sur la carte, on suggère M2a » ; « MEGAドリームex » se
   lisait « 4ex »). Les sets d'avant Noir et Blanc n'ont pas de code imprimé : ils gardent leur nom. */
const SET_CODE_SERIES = new Set(['BW', 'XY', 'SM', 'S', 'SV', 'M']);
const setCode = s => (s && s.reg === 'ja' && SET_CODE_SERIES.has(s.serie) ? s.id : '');
function setName(s, lang) { const n = s.name; return (lang && n[lang]) || n[S.nameLang] || (UI === 'fr' ? n.fr || n.en : n.en || n.fr) || setCode(s) || (latin(n.ja) ? n.ja : '') || n.id || n.ja || Object.values(n)[0] || s.id; }
const year = s => (s.date || '').slice(0, 4);
// np : numéro tel qu'imprimé (« 286/SM-P », « No. 025 ») ; nn : carte sans numéro imprimé (promos japonaises CardCorpus, 04/12/2026)
const numLabel = c => c.x ? (c.att || '').slice(0, 28) : c.nn ? tr('Sans numéro') : c.np ? c.np : c.num + (PKM && (c.tot || c.set.count) ? '/' + (c.tot || c.set.count) : '');
// Total imprimé à côté du numéro : celui du set, ou celui de la carte quand il change d'une carte à l'autre (Gem Pack chinois, « 0101/07 »)
const totN = c => String(c.tot || c.set.count || '').replace(/^0+(?=\d)/, '');
const ill = c => (c.i != null ? DB.ills[c.i] : '');
const RAR_FR = { Common: 'Commune', Uncommon: 'Peu commune', Rare: 'Rare', 'Rare Holo': 'Rare holo', 'Holo Rare': 'Rare holo', 'Secret Rare': 'Rare secrète', 'Ultra Rare': 'Ultra rare', 'Double rare': 'Double rare', 'Illustration rare': 'Illustration rare', 'Special illustration rare': 'Illustration spéciale rare', 'Hyper rare': 'Hyper rare', 'Shiny rare': 'Rare chromatique', 'Shiny Ultra Rare': 'Ultra rare chromatique', 'Full Art Trainer': 'Dresseur pleine illustration', 'Amazing Rare': 'Magnifique rare', 'Radiant Rare': 'Radieuse', Vitrine: 'Showcase', None: '' };
const rar = c => (c.r != null ? DB.rars[c.r] : '');
// Finition d'une carte reconnue, que l'Analyse complète doit connaître sans qu'on ait à la dire (30/11/2026, Lugia Aquapolis
// cristal) : e-Card (bordures inégales par design), « Cristal » (numéros au-delà du set dans Aquapolis et Skyridge), holo,
// foils texturés des raretés récentes. Renvoie null si la carte n'est pas reconnue.
const RAR_TEXTURE = /illustration rare|special illustration|ultra rare|hyper rare|secret rare|rgb|shiny|full art|amazing|radiant|gold|rainbow/i;
// Réimpression anniversaire (25 ans, 30 ans) : la carte d'origine, imprimée avant avec le même nom et le même illustrateur
// (Lugia Cristal 30ᵉ Anniversaire → Lugia Aquapolis 149/147). Elle garde la mise en page de l'origine (bordures e-Card).
function origineTampon(c) {
  if (!c || !c.set || typeof TAMPON_SETS === 'undefined' || !TAMPON_SETS.has(c.set.id) || c.i == null) return null;
  const nom = norm(c.n && c.n.en || ''), num = String(c.num).replace(/^0+/, '');
  const l = CARDS.filter(x => x !== c && x.i === c.i && x.set && !TAMPON_SETS.has(x.set.id) && x.set.reg === c.set.reg && norm(x.n && x.n.en || '') === nom && (!c.set.date || !x.set.date || x.set.date < c.set.date));
  return l.find(x => String(x.num).replace(/^0+/, '') === num) || l[0] || null;
}
function finitionCarte(c) {
  if (!c || !PKM || !c.set) return null;
  const o = origineTampon(c), base = o || c; // e-Card et cristal : d'après la carte d'origine (même mise en page)
  const serie = base.set.serie || '', ecard = serie === 'ecard' || (base.set.reg === 'ja' && serie === 'e'), n = parseInt(base.num, 10), r = rar(c) || '';
  const cristal = (base.set.id === 'ecard2' || base.set.id === 'ecard3') && n > base.set.count;
  /* Full arts d'Épée et Bouclier (V, VMAX, Dresseurs en pleine carte ; 20/12/2026, Feunard V 177/192 de Jérémie) : une fine bande
     argentée fait le tour, l'illustration passe par-dessus par endroits et la bande du bas, qui porte la ligne du copyright,
     est plus large par dessin (mesuré sur l'image officielle : 2,4 mm en haut, 3,9 mm en bas, 2,6 mm sur les côtés). */
  const bande = (serie === 'swsh' || (base.set.reg === 'ja' && serie === 'S')) && /^(ultra rare|secret rare)$/i.test(r) && !/(tg|gg)$/.test(base.set.id);
  return { ecard, cristal, bande, rgb: estRGB(c), holo: !!(c.f & 1), texture: RAR_TEXTURE.test(r), nom: cardName(c, 'en'), set: setName(c.set), annee: (c.set.date || '').slice(0, 4), num: numLabel(c), rarete: r };
}
// Phrase donnée à l'IA de l'Analyse complète (recto seulement) : la carte reconnue et ce qui, sur elle, n'est pas un défaut
// Image officielle de la carte reconnue (recto seulement : pas encore d'image du dos de référence), que l'Analyse compare à la
// photo pour trouver les plis et les rayures (traits.js). null si la carte n'a pas d'image sur un site qui permet la comparaison.
function refIA(c, side) {
  try {
    if (!c || side !== 'recto') return null;
    const l = imgOrder(c, PKM ? prefLang(c) : 'x')[0]; if (!l) return null;
    const u = imgUrl(c, l, 'high');
    return typeof u === 'string' && /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io|cards\.scryfall\.io|(www\.)?callitcards\.com\/img\/)[^?#]*$/.test(u) ? u : null;
  } catch (e) { return null; }
}
function finitionIA(c, side) {
  const f = side === 'recto' && finitionCarte(c); if (!f || !(f.cristal || f.holo || f.texture || f.ecard)) return ''; // carte simple : rien à préciser, la lecture reste la même
  const t = [`Carte reconnue par l'appli : ${f.nom}, ${f.set}${f.annee ? ' (' + f.annee + ')' : ''}, n° ${f.num}${f.rarete && f.rarete !== 'None' ? ', rareté ' + f.rarete : ''}.`];
  if (f.cristal) t.push("C'est une carte « Cristal » de l'époque e-Card : tout le recto, cadre et bordures compris, est recouvert d'un holo cristal en relief, avec des paillettes, des reflets en éclats et un motif régulier qui scintille. Ce motif et ses reflets sont l'impression normale de la carte : ce ne sont ni des rayures, ni des points blancs, ni des plis, ni des taches. Un défaut doit casser ce motif (trait isolé qui le coupe, creux, bosse, blanc sur l'arête).");
  else if (f.holo) t.push("L'illustration est holographique : ses reflets et son motif brillant ne sont pas des défauts.");
  if (f.texture && !f.cristal) t.push('Cette rareté a souvent une surface texturée en relief : voir la règle des foils texturés.');
  if (f.ecard) t.push("Carte de l'époque e-Card : la bordure gauche et la bordure du bas sont plus larges par design (ce n'est ni un défaut ni un décentrage).");
  return t.join(' ');
}
const rarFr = c => { const r = rar(c); return r in RAR_FR ? RAR_FR[r] : r; };
const excluded = () => new Set(S.excluded);
function visibleLangs(c) { const ex = excluded(); return c.langs.filter(l => !ex.has(l)); }
function isHidden(c) { if (!S.exclSearch || anyLang.has(c.key) || !S.excluded.length) return false; return c.langs.length > 0 && visibleLangs(c).length === 0; }
function langList(codes) { return codes.map(l => (LANG[l] || { name: l }).name.toLowerCase()); }
// Noms de langues dans la langue de l'appli (minuscules en français, espagnol, italien ; majuscule en anglais et allemand)
function langNames(codes) { return codes.map(l => { const t = tr((LANG[l] || { name: l }).name); return /^(fr|es|it)$/.test(UI) ? t.toLowerCase() : t; }); }
function joinFr(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1]; }

/* ---------- Images TCGdex, avec repli sur une autre langue ---------- */
const imgOk = new Map();   // clé carte → langue qui a marché
const imgBad = new Set();  // "clé|langue" en échec
// Cartes anciennes (avant 2003-07, époque Wizards) : hors anglais, TCGdex n'a souvent que des photos d'amateurs
// (floues, de travers). On montre l'image anglaise, scannée proprement, avec la mention « image de la version anglaise ».
const isVintage = c => PKM && c.set.reg === 'en' && (c.set.date || '9') < '2003-07';
// Images réellement disponibles (data/images.json, vérifié chaque semaine) : on évite les essais inutiles
let IMGS = null;
// IMGS_PRET : promesse tenue quand la liste est arrivée (la salle 3D l'attend : sans elle, des adresses d'images qui n'existent pas)
const IMGS_PRET = fetch('data/images.json').then(r => r.ok ? r.json() : null).then(j => { if (j && DB && j.cards === DB.generated) { IMGS = j; imgBad.clear(); render(); } else if (j) IMGS = j; if (DB) preparerRecherche(); }).catch(() => {});
const imgMask = c => { if (!PKM || !IMGS || !IMGS.mask || IMGS.cards !== DB.generated) return null; const D = '0123456789abcdefghijklmnopqrstuvwxyz'; return D.indexOf(IMGS.mask[c.idx * 2]) * 36 + D.indexOf(IMGS.mask[c.idx * 2 + 1]); };
// 2e source (pokemontcg.io) : seulement les images relevées dans data/images.json, où chaque carte a été vérifiée
const ptcgPath = c => (imgMask(c) != null && IMGS.ptcg && IMGS.ptcg[c.idx]) || null;
// 3e source (CardCorpus, base ouverte) : cartes sans image ailleurs, reliées par leur produit Cardmarket dans data/images.json
// Carte hors base (cm_extra) : l'image CardCorpus de son produit Cardmarket (data/cm_extra_images.json, c.cc)
const ccId = c => c.x ? c.cc || null : (imgMask(c) != null && IMGS.cc && IMGS.cc[c.idx]) || null;
// Image prise à la main ailleurs (IMAGES_MANUELLES de outils/verifier_images.py, 12/12/2026) : lue par callitcards.com/api/image
const urlImg = c => (!c.x && imgMask(c) != null && IMGS.url && IMGS.url[c.idx]) || null;
// Sa langue : la pastille de l'image écrivait « URL » sur ces 40 cartes (24/12/2026)
const urlLang = c => c.set.reg === 'en' ? 'en' : /\/tw\//.test(urlImg(c) || '') ? 'zh-tw' : 'ja';
// Image d'un autre set : la même carte, avec le même dessin, imprimée ailleurs. Seulement pour une carte qui n'a aucune
// image à elle, et seulement les cas relevés dans data/images.json (alt : rang de la carte → rang de celle qui prête son image).
const altCard = c => { const j = imgMask(c) != null && IMGS.alt ? IMGS.alt[c.idx] : null; const o = j == null ? null : CARDS[j]; return o && o !== c && o.idx === j && (imgMask(o) > 0 || ptcgPath(o) || ccId(o)) ? o : null; };
const hasImg = c => { if (c.x) return !!c.cc; if (!PKM) return !!c.im; const m = imgMask(c); return m == null || m > 0 || !!ptcgPath(c) || !!ccId(c) || !!altCard(c); };
function imgOrder(c, want, force) {
  if (c.x) return c.cc && !imgBad.has(c.key + '|cc') ? ['cc'] : [];
  if (!PKM) return c.im ? ['x', ...(DB.fullImage ? ['t'] : [])].filter(l => !imgBad.has(c.key + '|' + l)) : [];
  const base = c.set.reg === 'en' ? ['en', 'fr', 'es', 'it', 'pt', 'de'] : ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn'];
  const m = imgMask(c);
  const okL = m == null ? base : base.filter((l, i) => m & (1 << i));
  const pref = force ? [force] : isVintage(c) ? ['en'] : [want, S.nameLang, ...visibleLangs(c)];
  const order = [...new Set([...pref.filter(l => okL.includes(l)), ...okL])];
  if (ptcgPath(c)) order.push('ptcg');
  if (!order.length && ccId(c)) order.push('cc');
  if (!order.length && urlImg(c)) order.push('url');
  if (!order.length && altCard(c)) order.push(...imgOrder(altCard(c), want).filter(l => l[0] !== '@').map(l => '@' + l)); // « @en » : l'image anglaise de l'autre carte
  return order.filter(l => !imgBad.has(c.key + '|' + l));
}
// Magic, juste après l'ouverture : les adresses des images ne sont pas encore là (chargerImages). Les cartes affichées
// montrent une image vide (IMG_VIDE), remplie à leur arrivée ; ailleurs, l'adresse « data:, » ne se charge pas (rien de faux).
const IMG_VIDE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const imAttente = c => !PKM && c.im === 1 && !!DB && DB.imAttente === true;
const imgSrc = (c, l, q) => (imAttente(c) ? IMG_VIDE : imgUrl(c, l, q));
const imgUrl = (c, l, q) => l && l[0] === '@' ? imgUrl(altCard(c) || c, l.slice(1), q) : !PKM ? imAttente(c) ? 'data:,' : (q === 'high' && l === 'x' && DB.fullImage ? DB.fullImage : DB.imageBase).replace('{im}', c.im).replace('{size}', q === 'high' ? 'large' : 'normal') : l === 'ptcg' ? 'https://images.pokemontcg.io/' + ptcgPath(c) + (q === 'high' ? '_hires' : '') + '.png' : l === 'cc' ? 'https://img.cardcorpus.com/s1/' + (q === 'high' ? 960 : 480) + '/' + ccId(c) + '.avif' : l === 'url' ? (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com/' : '/') + 'api/image?u=' + encodeURIComponent(urlImg(c)) : DB.imageBase.replace('{lang}', l).replace('{serie}', encodeURIComponent(c.set.serie)).replace('{set}', encodeURIComponent(c.set.id)).replace('{num}', encodeURIComponent(c.num)).replace('high.webp', q + '.webp');

const COUNTRY_LANG = { FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', IT: 'it', DE: 'de', AT: 'de', CH: 'de', ES: 'es', PT: 'pt', JP: 'ja' };
function prefLang(c) {
  const vis = visibleLangs(c);
  for (const l of [S.nameLang, COUNTRY_LANG[S.country], 'en']) if (l && vis.includes(l)) return l;
  return vis[0] || c.langs[0] || (c.set.reg === 'en' ? 'en' : 'ja');
}
function cimg(c, opts = {}) {
  const own = opts.it ? colExtra('photo', opts.it, c, opts) : ''; if (own) return own; // la photo de mon exemplaire, si j'en ai pris une (collection.js)
  const want = PKM ? opts.lang || prefLang(c) : 'x';
  const q = opts.big ? 'high' : 'low';
  const order = imgOrder(c, want, opts.force);
  const first = order[0];
  const badge = opts.badge ? `<span class="badge">${esc(opts.badge)}</span>` : '';
  const label = esc(cardName(c));
  if (!first) return `<div class="cimg noimg">${badge}<div class="ph">${label}<br>image indisponible</div></div>`;
  return `<div class="cimg" data-want="${esc(want)}"><img loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async" alt="${label}" src="${imgSrc(c, first, q)}" data-key="${esc(c.key)}" data-q="${q}" data-lang="${esc(first)}" data-order="${esc(order.join(','))}">${badge}<div class="ph">${label}</div><span class="fallback"></span></div>`;
}
// L'image seule, sans le cadre de cimg (petites vignettes) : mêmes secours, une autre langue puis une autre source (24/12/2026)
function imgNue(c, plus = ' alt=""') {
  const o = imgOrder(c, PKM ? prefLang(c) : 'x'); if (!o.length) return '';
  return `<img src="${esc(imgSrc(c, o[0], 'low'))}" loading="lazy" decoding="async" data-key="${esc(c.key)}" data-q="low" data-lang="${esc(o[0])}" data-order="${esc(o.join(','))}"${plus}>`;
}
function fbLabel(fb, short, long) {
  fb.textContent = short;
  if (long) { const t = typeof tr === 'function' ? tr(long) : long; fb.title = t; fb.setAttribute('aria-label', t); } else { fb.removeAttribute('title'); fb.removeAttribute('aria-label'); }
}
function markFallback(img) {

  const box = img.parentElement, want = box.dataset.want, cu = img.dataset.lang === 'url' ? BYKEY.get(img.dataset.key) : null, got = cu ? urlLang(cu) : img.dataset.lang;
  if (got === 'x' || got === 't') return;
  const fb = box.querySelector('.fallback');
  if (got[0] === '@') { // image prêtée par la même carte d'un autre set : on le dit toujours
    const c = BYKEY.get(img.dataset.key), o = c && altCard(c), l = got === '@ptcg' ? 'en' : got === '@cc' ? (o && o.set.reg === 'en' ? 'en' : 'ja') : got.slice(1);
    box.classList.add('fb'); box.classList.toggle('fb-langue', !!(o && c && o.set.reg !== c.set.reg));
    // Une pastille courte sur l'image (« EN », « autre set ») ; la phrase entière au survol et pour les lecteurs d'écran
    // Collection Classique (réimpression à tampon anniversaire) : l'image prêtée est celle de la carte d'origine, sans le tampon.
    // « autre set » laissait croire à une mauvaise version (Raikou 30ᵉ, Jérémie le 14/12/2026)
    if (fb && c && c.set && TAMPON_SETS.has(c.set.id) && o && o.set.reg === c.set.reg) fbLabel(fb, 'sans tampon', 'image de la carte d’origine, sans le tampon anniversaire');
    else if (fb) fbLabel(fb, o && o.set.reg !== c.set.reg ? l.toUpperCase() : 'autre set', o && o.set.reg !== c.set.reg ? 'image de la version ' + (LANG_OF[l] || l) : 'image d’un autre set');
    return;
  }
  if (got === 'cc') { box.classList.remove('fb'); if (fb) fbLabel(fb, '', ''); return; } // l'image de la carte elle-même, dans sa langue
  box.classList.toggle('fb', want !== got);
  box.classList.toggle('fb-langue', want !== got); // simple écart de langue de l'image : caché sur les tuiles de Ma collection (17/12/2026), qui portent déjà la langue de mon exemplaire
  if (fb) { const g = got === 'ptcg' ? (want === 'en' ? '' : 'en') : want !== got ? got : ''; fbLabel(fb, g.toUpperCase(), g ? 'image de la version ' + (LANG_OF[g] || g) : ''); }

  if (got === 'ptcg') box.classList.toggle('fb', want !== 'en');
}
document.addEventListener('load', e => {
  if (e.target.classList && e.target.classList.contains('img-attend')) e.target.classList.remove('img-attend');
  if (e.target.dataset && e.target.dataset.yp) yearPop(e.target.closest('.year-pics'));
  if (e.target.classList && e.target.classList.contains('seal-logo')) { e.target.parentNode.classList.add('has-logo'); return; }
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.dataset.key || img.getAttribute('src') === IMG_VIDE) return;
  imgOk.set(img.dataset.key, img.dataset.lang); markFallback(img);
}, true);
document.addEventListener('error', e => {
  if (e.target.classList && e.target.classList.contains('seal-logo')) { const [a, ...suite] = (e.target.dataset.alt || '').split(' '); if (a) { if (suite.length) e.target.dataset.alt = suite.join(' '); else delete e.target.dataset.alt; e.target.src = a; } else { const box = e.target.parentNode; e.target.remove(); if (box && box.classList.contains('seal-sect-logo')) box.remove(); } return; }
  // Logo de set absent dans la langue de l'appli : le logo anglais (17/12/2026 : l'ancien onerror écrit dans la page était refusé par la protection du site)
  if (e.target.classList && e.target.classList.contains('arr-logo')) { // sans logo du tout (Règne Delta, Collection Classique 30ᵉ) : la carte phare du set (24/12/2026)
    const lg = e.target, a = lg.dataset.alt, alt = window.CallItArrivee && CallItArrivee.sansLogo; if (a) { delete lg.dataset.alt; lg.src = a; } else if (alt) alt(lg); else lg.remove(); return;
  }
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.dataset.key) return;
  if (!img.isConnected) return; // image retirée de l'écran pendant son chargement (on a changé de page) : ce n'est pas une image absente
  // Coupure passagère (revue du 24/12/2026) : l'image existe d'après nos listes, c'est le réseau qui a raté. On redemande la même
  // image (0,8 s après, puis par callitcards.com) avant de passer à une autre langue ou d'écrire « image indisponible ».
  if (imgRelance(img)) return;
  imgBad.add(img.dataset.key + '|' + img.dataset.lang);
  const order = img.dataset.order.split(','); const next = order[order.indexOf(img.dataset.lang) + 1];
  const c = BYKEY.get(img.dataset.key);
  if (next && c) { img.dataset.lang = next; img.src = imgUrl(c, next, img.dataset.q); }
  else if (c && !imgRetry.has(c.key)) { // tout a échoué : une coupure passagère ? on réessaie une fois, quelques secondes plus tard
    imgRetry.add(c.key);
    setTimeout(() => { order.forEach(l => imgBad.delete(c.key + '|' + l)); if (img.isConnected) { img.dataset.lang = order[0]; const u = imgUrl(c, order[0], img.dataset.q); img.src = /^https:[^?]*$/.test(u) ? u + '?r=1' : u; } }, 3000);
  }
  else { const box = img.parentElement; box.classList.add('noimg'); box.classList.remove('fb'); img.remove(); const ph = box.querySelector('.ph'); if (ph) ph.innerHTML += '<br>image indisponible'; }
}, true);
const imgRetry = new Set();
const imgEssais = new Map(); // « clé|langue|qualité » → nombre de nouvelles demandes déjà faites
// Cette image existe-t-elle d'après data/images.json (Pokémon) ou la base du jeu ? null : liste pas encore lue
function imgSure(c, l) {
  if (!PKM) return !!c.im && !imAttente(c);
  if (c.x) return l === 'cc' && !!c.cc;
  if (l[0] === '@') { const o = altCard(c); return !!o && imgSure(o, l.slice(1)); }
  if (l === 'ptcg') return !!ptcgPath(c); if (l === 'cc') return !!ccId(c); if (l === 'url') return !!urlImg(c);
  const m = imgMask(c), i = (c.set.reg === 'en' ? ['en', 'fr', 'es', 'it', 'pt', 'de'] : ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn']).indexOf(l);
  return m != null && i >= 0 && !!(m & (1 << i));
}
function imgRelance(img) {
  const c = BYKEY.get(img.dataset.key), l = img.dataset.lang; if (!c || !l || !imgSure(c, l)) return false;
  const k = c.key + '|' + l + '|' + img.dataset.q, n = imgEssais.get(k) || 0, u = imgUrl(c, l, img.dataset.q);
  const parSite = /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io|img\.cardcorpus\.com|cards\.scryfall\.io)\//.test(u);
  if (n > 1 || !/^(https?:|\/?(img|api)\/)/.test(u)) return false;
  imgEssais.set(k, n + 1); img.classList.add('img-attend');
  setTimeout(() => { if (img.isConnected && img.dataset.lang === l) img.src = n && parSite ? 'https://callitcards.com/api/image?u=' + encodeURIComponent(u) : u + (u.includes('?') ? '&' : '?') + 'r=' + (n + 1); }, n ? 1500 : 800);
  return true;
}
// Le réseau revient : les images ratées pendant la coupure sont redemandées
window.addEventListener('online', () => { if (!imgBad.size && !imgEssais.size) return; imgBad.clear(); imgRetry.clear(); imgEssais.clear(); if (DB && app.querySelector('.cimg.noimg, .cimg .img-attend') && !document.querySelector('dialog[open]')) render(true); });
// Autres images (photos du Social, produits, boutiques…) : une nouvelle demande, puis jamais de pictogramme d'image cassée
document.addEventListener('error', e => {
  const im = e.target; if (!(im instanceof HTMLImageElement) || im.dataset.key || im.classList.contains('seal-logo') || im.classList.contains('arr-logo')) return;
  const u = im.getAttribute('src') || ''; im.classList.add('img-attend');
  if (im.dataset.relance || !/^https?:\/\/[^?]+$/.test(u)) return;
  im.dataset.relance = '1'; setTimeout(() => { if (im.isConnected && im.getAttribute('src') === u) im.src = u + '?r=1'; }, 1200);
}, true);

/* ---------- Recherche ---------- */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '') };
}
const FULLART = new Set(['Illustration rare', 'Special illustration rare', 'Full Art Trainer', 'Character Rare', 'Character Super Rare', 'Shiny Ultra Rare', 'Ultra Rare', 'Hyper rare', 'Secret Rare', 'Mega Hyper Rare'].map(r => r));
const AR_SIR = new Set(['Illustration rare', 'Special illustration rare']);
const PRESETS = {
  illus: { label: 'Pleine illustration', test: c => FULLART.has(rar(c)) && c.set.date >= '2016' },
  holo: { label: 'Holo anciennes', test: c => (c.f & 1) && c.set.date && c.set.date < '2003-07' && c.set.reg === 'en' },
  japon: { label: 'Japonaises', test: c => c.set.reg === 'ja' && c.langs.includes('ja') },
  first: { label: 'Éditions 1', test: c => c.f & 2 },
  petitprix: { get label() { return 'AR et SIR à moins de ' + money(5 * echDevise(), null, 0); }, test: c => AR_SIR.has(rar(c)) && price(c) != null && toUser(price(c)) < 5 * echDevise() }
};

// Noms français connus pour des cartes dont la base n'a que le nom anglais
const NAME_ALIAS = { 'Ancient Mew': 'Mew Antique', 'Pokémon Illustrator': 'Pikachu Illustrator' };
/* Texte de recherche de chaque carte (hay) : tous ses noms, son set, son illustrateur, son Pokémon.
   Préparé par petits morceaux pendant les temps morts après le premier affichage (prepareHay), pour que l'appli s'ouvre
   sans attendre ; ensureHay() finit le travail d'un coup si une recherche arrive avant. */
let hayAt = 0; // cartes de CARDS déjà prêtes (CARDS ne fait que grandir ; rangé avec chaque jeu par setGame)
// Noms aussi sans espaces ni tirets : « mcharizard » trouve « M Charizard EX », « mdracaufeu » trouve « M-Dracaufeu EX ».
// Même texte que norm([noms, alias, noms du set, set, illustrateur, Pokémon, noms serrés].join(' | ')), en plus rapide
// (vérifié identique sur les 40 201 cartes) : le set, l'illustrateur et le Pokémon ne sont mis en forme qu'une fois par base,
// un nom avec accents ou dans une autre écriture une fois en tout, et le texte sans accent saute la décomposition.
const NON_ASCII = /[^\x00-\x7f]/, TIGHT_CH = /[\s\-‐]/; // TIGHT_CH : les caractères qu'enlève nameTight
const normQ = s => (NON_ASCII.test(s) ? norm(s) : s.replace(/`/g, "'").toLowerCase());
const normNQ = new Map();
const normN = s => { if (!NON_ASCII.test(s)) return s.replace(/`/g, "'").toLowerCase(); let v = normNQ.get(s); if (v === undefined) { v = norm(s); normNQ.set(s, v); } return v; };
let hayDB = null, haySet = null, hayIll = null, haySp = null;
function cardHay(c) {
  if (hayDB !== DB) { hayDB = DB; haySet = new Map(); hayIll = []; haySp = {}; }
  const st = c.set, n = c.n, tk = [];
  let a = '', t = '';
  for (const l in n) {
    const s = n[l], q = normN(s); a += q + ' | ';
    const ts = TIGHT_CH.test(s) ? nameTight(s) : s;
    if (!tk.includes(ts)) { tk.push(ts); t += ' | ' + (ts === s ? q : normN(ts)); }
  }
  let sq = haySet.get(st); if (sq === undefined) { sq = normQ(Object.values(st.name).concat(st.id).join(' | ')); haySet.set(st, sq); }
  let iq = ''; if (c.i != null) { iq = hayIll[c.i]; if (iq === undefined) iq = hayIll[c.i] = normQ(DB.ills[c.i] || ''); }
  let pq = ''; if (c.dex) { pq = haySp[c.dex]; if (pq === undefined) pq = haySp[c.dex] = normQ(DB.species[c.dex] || ''); }
  // ev : événement ou offre qui a distribué la carte (« Munch: A Retrospective ») : on la retrouve en le tapant
  return a + normQ(NAME_ALIAS[n.en] || '') + ' | ' + sq + ' | ' + iq + ' | ' + pq + (c.ev ? ' | ' + normQ(c.ev) : '') + t;
}
function ensureHay(ms) {
  const t0 = ms ? performance.now() : 0;
  for (; hayAt < CARDS.length; hayAt++) {
    const c = CARDS[hayAt]; if (c.hay == null) c.hay = cardHay(c);
    // Nom affiché mais absent de la base (repris d'une autre carte) : on trouve aussi la carte en le tapant
    if (PKM && !c.hayL) { if (ms && !c.n[S.nameLang] && !c.n.en && nlEtape()) return false; c.hayL = 1; const t = nomLocal(c), o = c.set.reg === 'ja' && c.n.ja && latin(c.n.ja) ? autresNoms(c, '')[0] : ''; for (const v of [t, o]) if (v) { const q = normN(v); if (!c.hay.includes(q)) c.hay += ' | ' + q; } }
    if (ms && (hayAt & 127) === 127 && performance.now() - t0 > ms) { hayAt++; return false; }
  }
  return true;
}
// Rend la main à l'écran entre deux tranches d'un long calcul (setTimeout attendrait au moins 4 ms)
const souffler = () => new Promise(ok => { const mc = new MessageChannel(); mc.port1.onmessage = () => { mc.port1.close(); ok(); }; mc.port2.postMessage(0); });
const whenIdle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(() => fn(null), 80));
// Commencé juste après le premier affichage, par tranches de 8 ms : l'écran reste fluide, et tout est prêt en moins d'une seconde.
// Les tranches s'enchaînent par un MessageChannel (setTimeout attendrait au moins 4 ms entre deux tranches).
// Une seule préparation à la fois : après un changement de jeu, elle continue sur les cartes du jeu affiché.
let hayMC = null;
function prepareHay() {
  if (hayMC) return;
  const mc = hayMC = new MessageChannel();
  mc.port1.onmessage = () => { if (ensureHay(8)) { mc.port1.close(); hayMC = null; preparerRecherche(); } else mc.port2.postMessage(0); };
  mc.port2.postMessage(0);
}
// Mew RGB du 30e anniversaire (23/12/2026) : trois cartes nommées « Mew » tout court, numérotées R, G et B. On les trouve aussi par
// « mew rgb » et par leur couleur (« mew rouge »). La couleur ne compte qu'avec un autre mot : « red » seul reste le Dresseur Red.
const RGB_MOTS = new Map([['rgb rvb r/g/b', 'rgb'], ['rouge red rot rojo rosso rossa 赤', 'r'], ['vert verte green grun verde 緑', 'g'], ['bleu bleue blue blau azul blu 青', 'b']]
  .flatMap(([mots, v]) => mots.split(' ').map(m => [m, v])));
const estRGB = c => rar(c) === 'RGB Rare';
function searchCards(params) {
  ensureHay();
  const raw = (params.get('q') || '').trim();
  const tokens = norm(raw).split(/\s+/).filter(Boolean);
  if (tokens.some(t => RGB_MOTS.get(t) === 'rgb')) { const i = tokens.indexOf('rare'); if (i >= 0) tokens.splice(i, 1); } // « RGB Rare », le nom de la rareté
  const rgb = tokens.map(t => { const v = PKM && RGB_MOTS.get(t); return v && (v === 'rgb' || tokens.length > 1) ? v : ''; });
  const ill = params.get('ill'), dex = params.get('dex'), set = params.get('set'), preset = PRESETS[params.get('preset')];
  const illSet = ill != null ? ((artistIndex().byKey.get(illKey(ill)) || {}).idx || new Set([DB.ills.indexOf(ill)])) : null;
  // Caméos : les cartes où ce Pokémon est dessiné sans en être le sujet (le nom tapé ne compte plus)
  const camSet = params.get('cameo') ? (PKM ? new Set((CAMEOS && CAMEOS.d[params.get('cameo')]) || []) : camGSet(params.get('cameo'))) : null;
  if (camSet) tokens.length = 0;
  if (!tokens.length && illSet == null && !dex && set == null && !preset && !camSet) return null;
  // Un mot qui n'existe dans aucun nom, set ou illustrateur (faute de frappe) : inutile de parcourir les cartes
  if (FZ && FZ.n === CARDS.length && FZ.db === DB && tokens.some((t, i) => !rgb[i] && /^[a-z0-9'.]+$/.test(t) && !/^0*\d+[a-z]?(\/\d+)?$/.test(t) && !FZ.blob.includes(t))) return [];
  const out = [];
  for (const c of CARDS) {
    if (camSet && !camSet.has(camSet.byName ? nameKey(c.n.en) : c.key)) continue;
    if (illSet && !illSet.has(c.i)) continue;
    if (dex && String(c.dex) !== dex) continue;
    if (set != null && String(c.s) !== set) continue;
    if (preset && !preset.test(c)) continue;
    let ok = true, score = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (rgb[i] && (rgb[i] === 'rgb' || c.numN === rgb[i]) && estRGB(c)) { score += 3; continue; }
      if (t.length === 1 && t >= 'a' && t <= 'z' && c.numN === t) { score += 3; continue; } // numéro d'une seule lettre : « mew r », « zarbi a »
      const m = /^0*(\d+[a-z]?)\/(\d+)$/.exec(t);
      if (m) { if (c.numN === m[1] && (!totN(c) || totN(c) === m[2])) { score += 3; continue; } ok = false; break; }
      if (/^\d+[a-z]?$/.test(t) && c.numN === t.replace(/^0+(?=\d)/, '')) { score += 2; continue; }
      const at = c.hay.indexOf(t);
      if (at < 0) { ok = false; break; }
      if (at === 0 || c.hay[at - 1] === ' ' || c.hay[at - 1] === '|') score += 1;
    }
    if (!ok) continue;
    if (tokens.length && Object.values(c.n || {}).concat(cardName(c)).some(n => nameTight(norm(n)) === tokens.join(''))) score += 5;
    if (c.x) score -= 1; // fiche Cardmarket seule (sans image) : après la carte de la base
    out.push([c, score]);
  }
  const by = S.sort;
  const pr = c => price(c) == null ? -1 : price(c);
  out.sort((a, b) =>
    by === 'prix-' ? pr(b[0]) - pr(a[0]) :
    by === 'prix+' ? ((pr(a[0]) < 0) - (pr(b[0]) < 0)) || pr(a[0]) - pr(b[0]) :
    by === 'ancien' ? (a[0].set.date || '9').localeCompare(b[0].set.date || '9') :
    by === 'recent' ? (b[0].set.date || '').localeCompare(a[0].set.date || '') :
    (b[1] - a[1]) || (b[0].set.date || '').localeCompare(a[0].set.date || ''));
  return out.map(x => x[0]);
}

/* ---------- Caméos ----------
   Un Pokémon dessiné dans l'illustration d'une autre carte (Dresseur, Stade, autre Pokémon…), sans en être le sujet.
   Liste de RotomAmiti (« RotomAmiti's Cameo Pokémon Card Database », Google Sheets public), utilisée avec son accord
   du 29/11/2026 : gratuite pour tous (jamais réservée à Pro) et toujours créditée avec le lien vers son tableau.
   data/cameos.json est construit par outils/cameos.py : seules les lignes dont le set et le numéro collent à une de nos
   cartes y sont, rien n'est deviné. Chargé à la première recherche d'un Pokémon. */
let CAMEOS = null, cameosLoading = null;
const loadCameos = () => cameosLoading || (cameosLoading = fetch('data/cameos.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => (CAMEOS = d || { d: {} })));
const cameoCount = dex => CAMEOS ? ((CAMEOS.d[dex] || []).filter(k => BYKEY.get(k)).length) : 0;
/* Caméo trop évident (17/12/2026, Jérémie sur « Tu avais remarqué Léviator ? » posé sur « Lien Spirituel Léviator » : « un peu
   obvious ») : le Pokémon est dans le nom de la carte, dans une des langues à alphabet latin (Lien Spirituel X, Méga-X-ex,
   Fossile …, Poupée Ronflex…), ou c'est sa propre carte (même n° de Pokédex, autre forme). Ces cartes restent dans la liste
   (recherche, compteur), mais Découvrir et le quiz ne les présentent plus comme un Pokémon « à remarquer ». */
let CAM_NOMS = null;
const camNorm = t => ' ' + (t || '').replace(/♀/g, ' f ').replace(/♂/g, ' m ').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const camSfx = t => (t || '').trim().replace(/[- ](ex|gx|v|vmax|vstar|break|lv\.? ?x|prime|legend)$/i, '');
function camEvident(c, dex) {
  if (!c) return false;
  if (c.dex && String(c.dex) === String(dex)) return true;
  if (!CAM_NOMS) { // nom le plus courant de chaque espèce dans chaque langue
    const cnt = new Map(), faits = new Map(); // cnt : espèce → langue → nom → nombre de cartes ; faits : un même nom n'est mis au propre qu'une fois
    for (const x of CARDS) if (x.dex && x.n) {
      let e = cnt.get(x.dex); if (!e) cnt.set(x.dex, e = {});
      for (const l in x.n) {
        const v = x.n[l]; let n = faits.get(v); if (n === undefined) faits.set(v, n = latin(v) ? camNorm(camSfx(v)) : '');
        if (n) { const m = e[l] || (e[l] = new Map()); m.set(n, (m.get(n) || 0) + 1); }
      }
    }
    CAM_NOMS = new Map();
    for (const [dex, e] of cnt) {
      const s = CAM_NOMS.get(String(dex)) || CAM_NOMS.set(String(dex), new Set()).get(String(dex));
      for (const l in e) { let b = '', n = 0; for (const [v, j] of e[l]) if (j > n) { b = v; n = j; } s.add(b); }
    }
    for (const [d, v] of Object.entries(DB.species || {})) (CAM_NOMS.get(String(d)) || CAM_NOMS.set(String(d), new Set()).get(String(d))).add(camNorm(camSfx(v)));
  }
  const noms = [...(CAM_NOMS.get(String(dex)) || [])].filter(s => s.length >= 5), siens = c.dex ? [...(CAM_NOMS.get(String(c.dex)) || [])] : [];
  // « Porygon-Z » n'est pas « Porygon » : on enlève d'abord le nom de l'espèce de la carte elle-même
  return Object.values(c.n || {}).some(v => { if (!latin(v)) return false; let t = camNorm(v); for (const s of siens) t = t.split(s).join(' '); return noms.some(s => t.includes(s)); });
}
/* Caméos des autres jeux (data/cameos/<jeu>.json, outils/cameos_jeux.py, relevé chaque mois) :
   Magic : étiquettes des illustrations du projet Tagger de Scryfall (données Scryfall : jamais payantes) ;
   Yu-Gi-Oh! : pages « Card Trivia » de Yugipedia (texte sous licence CC BY-SA 4.0 : crédit + lien).
   by = "key" (clés de cartes) ou "name" (nom anglais : toutes les impressions de la carte). Gratuit pour tous. */
const CAM_G = {}, CAM_G_SRC = { mtg: ['Scryfall Tagger', 'https://tagger.scryfall.com/'], ygo: ['Yugipedia', 'https://yugipedia.com/'] };
const nameKey = n => norm(n || '').replace(/[^a-z0-9]/g, '');
const loadCameosG = g => CAM_G[g] || (CAM_G[g] = fetch('data/cameos/' + g + '.json').then(r => r.ok ? r.json() : null).catch(() => null)
  .then(d => { d = d || { d: {}, names: {} }; d.idx = new Map(Object.entries(d.names || {}).map(([i, n]) => [nameKey(n), i])); return (CAM_G[g] = d); }));
const camG = () => CAM_G[GAME] && !CAM_G[GAME].then ? CAM_G[GAME] : null;
function camGSet(id) {
  const C = camG(), list = (C && C.d[id]) || [];
  const set = new Set(C && C.by === 'name' ? list.map(nameKey) : list); set.byName = !!(C && C.by === 'name'); return set;
}
// Nom affiché : celui de la carte dans la langue de l'appli quand on l'a (« Magicien Sombre »), sinon le nom de la liste
const camGNom = new Map();
const camGName = id => {
  const C = camG(), en = (C && C.names[id]) || id, k = GAME + '|' + id + '|' + UI;
  if (!camGNom.has(k)) { const ek = nameKey(en), c = CARDS.find(x => nameKey(x.n.en) === ek); camGNom.set(k, c ? cardName(c) : en); }
  return camGNom.get(k);
};
const camGN = new Map(); // nombre de cartes par personnage, compté une fois par base chargée
const camGCount = id => {
  const k = GAME + '|' + id + '|' + CARDS.length; if (camGN.has(k)) return camGN.get(k);
  const set = camGSet(id); let n = 0; for (const c of CARDS) if (set.has(set.byName ? nameKey(c.n.en) : c.key)) n++;
  camGN.set(k, n); return n;
};
// Le personnage que la recherche nomme (« Jace Beleren », « Dark Magician ») : seulement un nom exact de la liste
const querySubject = params => {
  const C = camG(); if (!C || params.get('set') || params.get('ill') || params.get('preset')) return '';
  if (C.idxN !== CARDS.length) { // les noms des cartes dans les autres langues mènent au même personnage (« Magicien Sombre »)
    for (const c of CARDS) { const id = C.idx.get(nameKey(c.n.en)); if (id) for (const n of Object.values(c.n)) { const k = nameKey(n); if (k && !C.idx.has(k)) C.idx.set(k, id); } }
    C.idxN = CARDS.length;
  }
  return C.idx.get(nameKey((params.get('q') || '').trim())) || '';
};
// Le Pokémon que la recherche nomme (« Psykokwak », « Psyduck », « Enton ») : celui des cartes qui portent exactement ce nom
function querySpecies(params, res) {
  if (!PKM || !res || !res.length || params.get('dex') || params.get('set') || params.get('ill') || params.get('preset')) return '';
  const qn = nameTight(norm((params.get('q') || '').trim())); if (!qn) return '';
  const found = new Set();
  for (const c of res) if (c.dex && Object.values(c.n || {}).concat(cardName(c)).some(n => nameTight(norm(n)) === qn)) { found.add(String(c.dex)); if (found.size > 1) return ''; }
  return found.size ? [...found][0] : '';
}

/* ---------- Fautes de frappe : « dracofeu » trouve Dracaufeu ----------
   Seulement quand la recherche normale ne trouve rien. On garde un dictionnaire des mots des noms de cartes
   (toutes les langues), des sets, des illustrateurs et des Pokémon, fait une fois à la première faute.
   Chaque mot introuvable est comparé aux mots du dictionnaire de deux façons :
   - à la lettre près (lettre en trop, en moins, changée ou inversée : « pikahcu », « charizrd ») ;
   - au son (« au » = « o », « ph » = « f », « c » = « k »… : « dracofeu », « pikachou », « ektoplasma »).
   Les débuts de mots comptent aussi, car la recherche se fait pendant la frappe (« dracof » → Dracaufeu). */
let FZ = null;
const fzSound = w => w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/sch/g, 'ch').replace(/qu/g, 'k').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's')
  .replace(/c/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/w/g, 'v').replace(/y/g, 'i').replace(/eau|au/g, 'o').replace(/ou|oo/g, 'u')
  .replace(/[ae]i/g, 'e').replace(/h/g, '').replace(/'/g, '').replace(/(.)\1+/g, '$1').replace(/(.{3,})e$/, '$1');
// Le dictionnaire se fait par petits morceaux (fzBuild s'arrête toutes les 2 000 lignes) : préparé pendant les temps morts,
// il ne bloque jamais l'écran ; si une faute arrive avant la fin, on finit d'un coup.
let fzJob = null;
function fzIndex() {
  if (FZ && FZ.n === CARDS.length && FZ.db === DB) return FZ;
  const job = fzJob && fzJob.n === CARDS.length && fzJob.db === DB ? fzJob : (fzJob = { n: CARDS.length, db: DB, it: fzBuild() });
  while (!job.it.next().done) { /* on finit */ }
  if (!FZ || FZ.n !== CARDS.length || FZ.db !== DB) { fzJob = { n: CARDS.length, db: DB, it: fzBuild() }; while (!fzJob.it.next().done) { /* dictionnaire effacé : on le refait */ } }
  return FZ;
}
function* fzBuild() {
  const n0 = CARDS.length, db = DB;
  const names = new Map(); // chaque nom n'est découpé qu'une fois, même s'il sert à des centaines de cartes
  const put = (str, cnt) => { if (str) names.set(str, (names.get(str) || 0) + cnt); };
  const att = new Set(); // cartes hors base : le texte qui les distingue
  for (let i = 0; i < n0; i++) { const c = CARDS[i], n = c.n || {}; for (const l in n) put(n[l], 1); if (c.att) att.add(c.att); if (i % 8000 === 7999) yield; }
  for (const s of db.sets) for (const n of new Set(Object.values(s.name || {}))) put(n, 3);
  for (const n of db.ills || []) put(n, 2);
  for (const n of Object.values(db.species || {})) put(n, 2);
  for (const [a, b] of Object.entries(NAME_ALIAS)) { put(a, 1); put(b, 1); }
  yield;
  const words = new Map(), RE = /[\s\-‐–—_,.:;()/!?«»"&+*]+/, keys = []; // mot sans accents → { w: mot affiché, n: nombre de cartes }
  let m = 0;
  for (const [str, cnt] of names) {
    const low = norm(str); keys.push(low);
    const raws = str.split(RE), ks = low.split(RE), same = raws.length === ks.length;
    for (let x = 0; x < ks.length; x++) {
      let k = ks[x]; if (k.length < 3) continue;
      if (!/^[a-z][a-z0-9']*$/.test(k)) { k = k.replace(/[^a-z0-9']/g, ''); if (k.length < 3 || !/^[a-z]/.test(k)) continue; }
      if (k.endsWith("'s")) k = k.slice(0, -2);
      const e = words.get(k);
      if (e) e.n += cnt; else words.set(k, { k, w: (same ? raws[x] : k).replace(/[^\p{L}\p{N}']/gu, '').replace(/['’]s$/, ''), n: cnt, _s: null });
    }
    if (++m % 2000 === 0) yield;
  }
  const by = new Map(); // rangés par première lettre : on ne compare qu'à ceux-là, avec le son de chaque mot
  m = 0; for (const e of words.values()) { const ch = e.k[0]; if (!by.has(ch)) by.set(ch, []); by.get(ch).push(e); e._s = fzSound(e.k); if (++m % 3000 === 0) yield; }
  yield;
  // Tous les textes cherchables bout à bout : savoir si un mot existe quelque part prend moins d'une milliseconde
  const tight = keys.map(nameTight).join('|'); yield;
  const blob = '|' + keys.join('|') + '|' + tight + '|' + db.sets.map(x => norm(x.id)).join('|') + '|' + norm([...att].join('|')) + '|';
  FZ = { n: n0, db, blob, by };
}
// Distance entre deux mots (lettre ajoutée, retirée, changée ou deux lettres inversées), on arrête dès que max est dépassé
const FZR = [new Int16Array(64), new Int16Array(64), new Int16Array(64)]; // trois lignes de calcul réutilisées (pas de mémoire à chaque mot)
function fzDist(a, b, max) {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la > 60 || lb > 60) return max + 1;
  let pp = FZR[0], p = FZR[1], r = FZR[2];
  for (let j = 0; j <= lb; j++) p[j] = j;
  for (let i = 1; i <= la; i++) {
    r[0] = i; let low = i; const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      let v = p[j - 1] + (ca === cb ? 0 : 1); const del = p[j] + 1, ins = r[j - 1] + 1;
      if (del < v) v = del; if (ins < v) v = ins;
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb && pp[j - 2] + 1 < v) v = pp[j - 2] + 1;
      r[j] = v; if (v < low) low = v;
    }
    if (low > max) return max + 1;
    const t = pp; pp = p; p = r; r = t;
  }
  return p[lb];
}
const fzMax = t => (t.length < 3 ? 0 : t.length < 6 ? 1 : t.length < 10 ? 2 : 3);
// Les mots les plus proches de t, du plus probable au moins probable
function fzWords(t, lim = 4) {
  const max = fzMax(t); if (!max) return [];
  const ts = fzSound(t), out = [], ix = fzIndex(), seen = new Set();
  // Première lettre du mot, ou une lettre qui se prononce pareil (c/k/q, f/p pour « ph », s/c/z, i/y, v/w)
  const SAME = { c: 'kqs', k: 'cq', q: 'kc', f: 'p', p: 'f', s: 'cz', z: 's', i: 'y', y: 'i', v: 'w', w: 'v' };
  for (const ch of new Set([t[0], ...(SAME[t[0]] || '')])) for (const e of ix.by.get(ch) || []) {
    if (e.k === t || seen.has(e)) continue; seen.add(e);
    const es = e._s;
    let dr = fzDist(t, e.k, max), d = dr;
    const ds = fzDist(ts, es, max) - 0.25; if (ds < d) d = ds; // même son : un peu mieux qu'une lettre près
    if (t.length >= 5 && e.k.length > t.length) { // mot pas fini (on tape encore)
      const pr = fzDist(t, e.k.slice(0, t.length), max); if (pr < dr) dr = pr;
      const dp = Math.min(pr, fzDist(ts, es.slice(0, ts.length), max)) + 0.5;
      if (dp < d) d = dp;
    }
    if (d > max || dr > max) continue; // le son seul ne suffit pas : il faut aussi rester à quelques lettres près
    if (e.k[0] !== t[0]) d += 0.5; // la première lettre est rarement fausse
    out.push([d, dr, e]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || b[2].n - a[2].n);
  const best = out.length ? out[0][0] : 0;
  return out.filter(x => x[0] <= best + 0.25).slice(0, lim).map(x => x[2]);
}
// Recherche sans résultat : on corrige les mots introuvables et on relance. Rend { q, res, alts, drop } ou null.
// Si tous les mots existent mais pas ensemble (« pikachu illustrator »), on propose la recherche sans le mot qui bloque.
function fuzzySearch(params, res) {
  if (res && res.length) return null;
  const raw = (params.get('q') || '').trim(); if (!raw) return null;
  const toks = raw.split(/\s+/).filter(Boolean), tn = toks.map(t => norm(t));
  const plain = t => /^0*\d+[a-z]?(\/\d+)?$/.test(t) || !/^[a-z0-9'.]+$/.test(t); // numéros, japonais… : jamais corrigés
  const known = t => fzIndex().blob.includes(t);
  const run = q => { const p = new URLSearchParams(params); p.set('q', q); return searchCards(p) || []; };
  let bad = tn.map((t, i) => (!plain(t) && !known(t) ? i : -1)).filter(i => i >= 0);
  if (!bad.length && toks.length === 1 && !plain(tn[0])) bad = [0];
  const opts = bad.map(i => fzWords(tn[i]));
  // Sans le mot qui bloque : d'abord celui qu'on ne sait pas corriger, sinon chaque mot en partant de la fin
  const dropOne = () => {
    if (toks.length < 2) return null;
    const first = bad.filter((i, j) => !opts[j].length), order = [...first, ...toks.map((_, i) => toks.length - 1 - i).filter(i => !first.includes(i))];
    for (const i of order) { const q = toks.filter((_, j) => j !== i).join(' '), r = run(q); if (r.length) return { q, res: r, alts: [], drop: toks[i] }; }
    return null;
  };
  if (!bad.length || opts.some(o => !o.length)) return dropOne();
  // Combinaisons des meilleures propositions, les plus probables d'abord ; on ne relance la recherche que si besoin
  let combos = [[]]; for (const o of opts) combos = combos.flatMap(c => o.map((_, k) => [...c, k])).slice(0, 64);
  combos.sort((a, b) => a.reduce((s, k) => s + k, 0) - b.reduce((s, k) => s + k, 0));
  const found = [], seen = new Set();
  for (const combo of combos.slice(0, 12)) {
    const words = toks.slice(); bad.forEach((i, j) => { words[i] = opts[j][combo[j]].w; });
    const q = words.join(' '), key = norm(q); if (seen.has(key)) continue; seen.add(key);
    if (found.length && toks.length === 1) { found.push({ q }); if (found.length >= 4) break; continue; } // un seul mot : il existe forcément
    const r = run(q); if (r.length) found.push({ q, res: r });
    if (found.length >= (toks.length === 1 ? 4 : 3)) break;
  }
  if (!found.length) return dropOne();
  return { q: found[0].q, res: found[0].res, alts: found.slice(1).map(x => x.q) };
}
// Le dictionnaire des fautes se prépare quand l'appli n'a rien d'autre à faire, pour qu'une faute ne fasse jamais attendre
function fzWarm() {
  const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 200));
  const step = dl => {
    if (!DB || !CARDS.length || (FZ && FZ.n === CARDS.length && FZ.db === DB)) return;
    if (!fzJob || fzJob.n !== CARDS.length || fzJob.db !== DB) fzJob = { n: CARDS.length, db: DB, it: fzBuild() };
    const end = performance.now() + Math.min(12, Math.max(4, dl && dl.timeRemaining ? dl.timeRemaining() : 8));
    while (performance.now() < end) if (fzJob.it.next().done) return;
    idle(step, { timeout: 2000 });
  };
  idle(step, { timeout: 4000 });
}

/* ---------- Vues ---------- */
const ICONS = {
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7.5 12.5l2 2M10.5 9.5l1.5 1.5M13.5 6.5l2 2"/>',
  deck: '<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 3h10a2 2 0 0 1 2 2v13"/>',
  tools: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  frame: '<path d="M9 4.5l3-2.5 3 2.5"/><rect x="4.5" y="4.5" width="15" height="17.5" rx="1.5"/><rect x="8" y="8" width="8" height="10.5" rx="1"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  // Ma collection : un classeur fermé avec ses anneaux (29/11/2026, choix D de Jérémie ; l'ancien rappelait « copier »)
  coll: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M8.5 2.5v19"/><path d="M4.5 7h2M4.5 12h2M4.5 17h2" stroke-width="1.6"/><rect x="11.3" y="7" width="5.4" height="7.5" rx=".8"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  chart: '<path d="M3 19l6-6 4 3 8-9"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  social: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.5-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.8 3 2.5 3.5 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
const icon = (n, w = 20) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
/* Logo : « Call » + « It! » en vert gain, sans la pastille « C! » (12/12/2026 : elle répétait le nom ; elle reste l'icône de l'appli et le favicon) */
function logo(size = 24) {
  return `<span class="logo" style="font-size:${size}px"><span><span class="marque"><span class="call">Call</span><span class="it">It!</span></span></span></span>`;
}
const G = () => S.face !== 'marche' && S.face !== 'joueur';
const J = () => S.face === 'joueur';

// Joueur : deux joueurs assis face à face, chacun sur sa chaise, la table et une carte au milieu (icône plus large que les autres)
const DUEL_ICON = '<svg width="25" height="17" viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="5" r="2.2"/><circle cx="27" cy="5" r="2.2"/><path d="M2 9v13M2 15h5M7 7.5v7h4v6.5M7 10l5.5 2.5M32 9v13M32 15h-5M27 7.5v7h-4v6.5M27 10l-5.5 2.5"/><path d="M13.5 12.5h7M14.5 12.5V22M19.5 12.5V22"/><rect x="15.6" y="8.6" width="2.6" height="3.4" rx=".5"/></svg>';
// Vues de l'appli : un bouton « Affichage » montre la vue en cours et ouvre le choix des trois vues
const FACES = [['galerie', 'Galerie', 'La beauté des cartes'], ['marche', 'Marché', 'La valeur et les affaires'], ['joueur', 'Joueur', 'Decks et tournois']];
const faceIcon = (k, w = 17) => k === 'joueur' ? DUEL_ICON.replace('width="25" height="17"', `width="${Math.round(w * 34 / 24)}" height="${w}"`) : icon(k === 'marche' ? 'chart' : 'frame', w);
const curFace = () => (G() ? 'galerie' : J() ? 'joueur' : 'marche');
// L'affichage (Galerie, Marché, Joueur) ne se change plus depuis les en-têtes (modèle d'écran du 27/11/2026) :
// il est dans Réglages et dans le menu. Les écrans qui appellent encore faceSwitch() n'affichent rien.
function faceSwitch() { return ''; }
function openFaceSheet() {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">Affichage</b><div class="tript">${FACES.filter(f => !SPORT_ON || f[0] !== 'joueur').map(([k, n, t]) => `<button class="tcard fc-${k} ${k === curFace() ? 'on' : ''}" value="${k}" aria-pressed="${k === curFace()}">${faceIcon(k, 30)}<b>${n}</b><span>${t}</span></button>`).join('')}</div><div class="small">Tu peux changer à tout moment.</div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (FACES.some(x => x[0] === v) && v !== curFace()) { S.face = v; saveS(); applyTheme(); render(); } });
  d.showModal();
}
function tabs(cur) {
  // Barre du bas (05/12/2026, parcours repensé) : « Profil » remplace « Réglages » ; les Réglages s'ouvrent depuis la roue de Mon profil
  if (cur === 'reglages' || cur === 'salles/u' || cur === 'moi') cur = 'salles/moi';
  // « Accueil » n'est allumé que sur l'accueil (17/12/2026, critique) : il le restait sur la fiche, le Scanner, les Sorties…
  if (cur === '' && !/^#?\/?(\?.*)?$/.test(location.hash)) cur = null;
  const t = [['', 'Accueil', 'home'], ['recherche', 'Recherche', 'search'], ['salles', 'Social', 'social'], ['collection', G() || J() ? 'Collection' : 'Portefeuille', 'coll'], ['salles/moi', 'Profil', 'user']];
  return `<div class="tabs"><nav aria-label="Navigation"><a class="brand" href="#/" aria-label="CallIt!, accueil">${logo(26)}</a>${t.map(([h, l, i]) => `<a href="#/${h}" ${cur === h ? 'aria-current="page"' : ''}>${icon(i, 22)}<span>${l}</span></a>`).join('')}<span class="tabs-end">${faceSwitch()}<button class="iconbtn" data-act="vymenu" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></span></nav></div>`;
}
// Écrans sans barre du bas sur téléphone (Importer, Messages…) : sur ordinateur, la barre du haut reste là comme partout (24/12/2026)
const barreOrdi = () => `<div class="barre-ordi">${tabs('')}</div>`;
// Page « introuvable » (06/12/2026, impasses) : jamais un message seul, toujours un bouton pour repartir
// Petit dessin à nous pour « on ne trouve pas / ça n'a pas marché » (13/12/2026, Jérémie : « un petit meme », puis « sur les cartes aussi,
// pour tout où on ne trouve pas ») : une carte KO qui agite le drapeau blanc. Tracé ici, aucune image reprise.
const oupsSvg = () => `<svg class="oups-svg" viewBox="0 0 72 72" overflow="visible" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    
    <g transform="rotate(-8 30 42)"><rect x="12" y="18" width="34" height="48" rx="5" fill="var(--surface, #fff)"/><rect x="16" y="22" width="26" height="40" rx="3" stroke="var(--gain)" stroke-width="1.6"/>
    <path d="M22 37 l5 4 M27 37 l-5 4 M33 37 l5 4 M38 37 l-5 4"/><path d="M23 52 c3 -3 9 -3 12 0"/><path d="M44 30 c2 3 2 5 0 6 c-2 -1 -2 -3 0 -6 z" fill="var(--gain)" stroke="none"/></g>
    <path d="M44 46 L53 41"/><g class="oups-baton"><path d="M52 41 L52 7"/><g class="oups-cote"><path class="oups-drapeau" d="M52 7 C56 4 60 10 66 7 C65 11 65 15 66 19 C60 22 57 16 52 19 Z" fill="var(--oups-drapeau, #fff)"><animate attributeName="d" dur=".75s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.33;.66;1" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1" values="M52 7 C56 4 60 10 66 7 C65 11 65 15 66 19 C60 22 57 16 52 19 Z;M52 7 C56 10 61 4 66 8 C66 12 66 15 65 19 C61 16 56 22 52 19 Z;M52 7 C57 6 61 9 66 6 C66 10 65 14 66 18 C61 21 57 17 52 19 Z;M52 7 C56 4 60 10 66 7 C65 11 65 15 66 19 C60 22 57 16 52 19 Z"/></path></g></g></svg>`;
const oupsBloc = (titre, corps) => `<div class="oups"><span class="oups-img">${oupsSvg()}</span><span class="oups-t">${titre ? `<b>${titre}</b>` : ''}${corps}</span></div>`;
function impasse(msg, b) {
  const [h, l] = (b || [['#/recherche', 'Chercher une carte']])[0];
  return `<div class="pad">${oupsBloc('', `<span>${msg}</span><span><a class="btn small primary" href="${h}">${tr(l)}</a></span>`)}</div>`;
}
// Écran vide « avec relief » (13/12/2026, revue des écrans : « pas des trucs plats ») : trois vraies cartes du jeu en éventail
// sur la nébuleuse, un titre, une phrase, un seul bouton vert et au plus un lien. Les cartes changent chaque jour.
function vrCartes(graine) {
  const j = Math.floor(Date.now() / 864e5) + (graine || 0);
  if (!vrCartes.memo || vrCartes.memo.n !== CARDS.length) vrCartes.memo = { n: CARDS.length, pool: CARDS.filter(c => !c.x && price(c) > 15 && imgOrder(c, 'fr').length).sort((a, b) => price(b) - price(a)).slice(0, 60) };
  const pool = vrCartes.memo.pool;
  return pool.length >= 3 ? [0, 1, 2].map(k => pool[(j * 7 + k * 19) % pool.length]) : [];
}
// Petite scène animée « comment ça se fait » (13/12/2026, Jérémie : « des petites vidéos explicatives sur comment ça se fait »).
// Trois temps qui tournent en boucle, avec une légende par temps ; tout en CSS, avec une vraie carte du jeu choisi.
function vrDemo(kind, c) {
  const k = c ? `<span class="vx-k">${cimg(c)}<i class="vx-reflet"></i></span>` : `<span class="vx-k vx-k-svg"><svg viewBox="0 0 63 88"><rect x="1.5" y="1.5" width="60" height="85" rx="4" fill="#f3d36b" stroke="#fff" stroke-width="2"/><rect x="8" y="10" width="47" height="34" rx="1.5" fill="#7fb6d9"/><rect x="8" y="50" width="47" height="4" rx="2" fill="#c9a640"/><rect x="8" y="58" width="36" height="3.5" rx="1.7" fill="#c9a640"/><rect x="8" y="65" width="42" height="3.5" rx="1.7" fill="#c9a640"/></svg><i class="vx-reflet"></i></span>`;
  const p = c && price(c) > 0 ? eur(price(c)) : '';
  const nom = c ? esc(cardName(c)) : '';
  // Légende : le numéro de l'étape en vert, la phrase en Fraunces, et trois traits qui se remplissent (comme des stories)
  const caps = l => `<span class="vx-cap">${l.map((t, i) => `<span class="vx-cap${i + 1}"><b>${i + 1}</b>${esc(t)}</span>`).join('')}<span class="vx-traits">${'<i></i>'.repeat(l.length)}</span></span>`;
  const viseur = '<span class="vx-tel"><i></i><i></i><i></i><i></i><span class="vx-scan"></span><span class="vx-flash"></span></span>';
  const doigt = '<span class="vx-doigt"></span>';
  const bulle = (cls, t, v) => `<span class="vx-bulle ${cls}"><span>${t}</span><b>${v}</b></span>`;
  const S = {
    collection: () => `${k}${viseur}${bulle('vx-b-col', nom, p)}<span class="vx-tuile"><span>${F('Ma collection')}</span><b>${p}</b><em>+1</em></span>${caps([F('Prends-la en photo'), F('Reconnue, avec sa cote'), F('Ajoutée à ta collection')])}`,
    photo: () => `<span class="vx-tapis"></span><span class="vx-ombre"></span><span class="vx-poche"><i></i></span>${k}${viseur}<span class="vx-ok">${icon('check', 14)}</span>${caps([F('Sors-la de la pochette'), F('À plat sur un fond uni'), F('Photo bien de face')])}`,
    classeurs: () => `<span class="vx-page"><span class="vx-anneaux"><i></i><i></i><i></i></span>${'<i></i>'.repeat(9)}</span>${k}${caps([F('Choisis un format'), F('Place tes cartes'), F('Comme un vrai classeur')])}`,
    envies: () => `${k}<span class="vx-coeur">${icon('heart', 16)}</span>${doigt}${bulle('vx-b2', F('Prix max'), p)}${caps([F('Touche le cœur'), F('Fixe ton prix max'), F('On te prévient')])}`,
    grader: () => `<span class="vx-flip">${k.replace('vx-k', 'vx-k vx-face')}<span class="vx-dos"><i></i></span></span><span class="vx-reg"><i></i><i></i></span>${bulle('vx-b1', F('Recto'), '52/48')}${bulle('vx-b2', F('Verso'), '55/45')}${caps([F('On mesure le recto'), F('Puis le verso'), F('On compare les prix')])}`,
    vendre: () => `${k}${bulle('vx-b1', F('Prix conseillé'), p)}${bulle('vx-b2', F('Annonce prête'), `${icon('share', 14)} ${F('Copier')}`)}${caps([F('Choisis ta carte'), F('Le bon prix'), F('L’annonce à copier')])}`,
    // Vérifier une annonce eBay (13/12/2026) : Partager dans l'appli eBay → CallIt! → cote et prix à ne pas dépasser (70 % de la cote)
    annonce: () => `${k}<span class="vx-share">${icon('share', 15)}</span>${doigt}${bulle('vx-b1', F('Partager avec'), 'CallIt!')}<span class="vx-traits-c"><i class="v o" style="left:0"></i><i class="v o" style="left:100%"></i><i class="h o" style="top:0"></i><i class="h o" style="top:100%"></i><i class="v c" style="left:6.5%"></i><i class="v c" style="left:94%"></i><i class="h c" style="top:5%"></i><i class="h c" style="top:95.5%"></i></span>${bulle('vx-b2', F('Centrage mesuré'), '52/48 · PSA 9')}${caps([F('Sur l’annonce, touche Partager'), F('Choisis CallIt!'), F('Centrage, cote et prix max')])}`,
    encheres: () => `${k}<span class="vx-chrono"><i></i><span class="vx-t1">2 h 00</span><span class="vx-t2">0 h 10</span><span class="vx-t3">0 h 05</span></span>${bulle('vx-b2', F('Plus que 5 min'), `${F('Max')} ${p}`)}${caps([F('Colle le lien eBay'), F('Fixe ton max'), F('On te prévient avant la fin')])}`
  };
  return S[kind] ? `<div class="vx vx-${kind}" aria-hidden="true">${S[kind]()}</div>` : '';
}
function videRiche(o) {
  const l = o.cartes === false ? [] : vrCartes([...String(o.titre)].reduce((a, ch) => a + ch.charCodeAt(0), 0));
  const art = o.demo && l.length ? vrDemo(o.demo, l[1]) : l.length ? `<div class="vr-cartes" aria-hidden="true">${l.map((c, k) => `<span class="vr-c vr-c${k}">${cimg(c)}</span>`).join('')}</div>`
    : `<div class="vr-pic" aria-hidden="true">${o.pic || icon('coll', 34)}</div>`;
  const acts = (o.actions || []).map(([h, lab, prim, extra]) => h == null ? `<button type="button" class="btn${prim ? ' primary' : ''}"${extra || ''}>${lab}</button>` : prim ? `<a class="btn primary" href="${h}"${extra || ''}>${lab}</a>` : `<a class="linkbtn" href="${h}"${extra || ''}>${lab}</a>`).join('');
  const pts = o.points ? `<ul class="vr-pts">${o.points.map(t => `<li>${icon('check', 14)}<span>${t}</span></li>`).join('')}</ul>` : '';
  const pad = o.cls === 'vr-dans' ? ['', ''] : ['<div class="pad">', '</div>'];
  return `${pad[0]}<div class="vr${o.cls ? ' ' + o.cls : ''}"><div class="vr-art">${art}</div><div class="vr-tx"><h2 class="vr-t">${o.titre}</h2>${o.texte ? `<p class="vr-p">${o.texte}</p>` : ''}${pts}<div class="vr-acts">${acts}</div></div></div>${pad[1]}`;
}
function backBtn(to) { return `<button class="iconbtn" data-act="back"${to ? ` data-to="${to}"` : ''} aria-label="Retour">${icon('back')}</button>`; }

// « dès X € » : prix bas Cardmarket (l'offre la moins chère, tous états), sinon la cote
function fromPrice(c) { const lo = pf(c, 'low'), p = lo > 0 ? lo : price(c); return p > 0 ? 'dès <b>' + eur(p) + '</b>' : 'pas encore de prix'; }
// Infos d'une vignette sur deux lignes : le set (coupé s'il est long), puis l'année ou le prix
function metaLines(meta) {
  const p = String(meta || '').split(' · ');
  return p.length < 2 ? `<span>${esc(meta)}</span>` : `<span>${esc(p[0])}</span><span>${esc(p.slice(1).join(' · '))}</span>`;
}
function tile(c, opts = {}) {

  const meta = (c.set.reg === 'ja' ? 'JP · ' : '') + (opts.meta != null ? opts.meta : `${setName(c.set)} · ${year(c.set)}`);
  return `<a class="tile" href="#/carte/${encodeURIComponent(c.key)}${opts.lang ? '?lang=' + encodeURIComponent(opts.lang) : ''}">${cimg(c, opts)}${heartBtn(c.key)}<span class="nm">${esc(cardName(c))}</span><span class="mt">${metaLines(meta)}</span>${opts.pour ? `<span class="mt pour">${esc(opts.pour)}</span>` : ''}${opts.from ? `<span class="from">${fromPrice(c)}</span>` : ''}${opts.cm ? cmGo(c) : ''}</a>`;
}
function langChips(c) {
  const ex = excluded(), ok = c.langs.filter(l => !ex.has(l));
  // Recherche allégée (11/12/2026) : plus de langues barrées, seulement celles que l'utilisateur garde
  // Drapeaux plutôt que les codes de langue (Jérémie, 11/12/2026) ; le code reste là où il n'y a pas de drapeau
  return `<span class="langs">${(ok.length ? ok : c.langs).map(l => langFlag(l) ? `<span class="lg fl ${ex.has(l) ? 'off' : ''}" title="${esc(tr(LANG[l].name))}" aria-label="${esc(tr(LANG[l].name))}">${langFlag(l)}</span>` : `<span class="lg ${ex.has(l) ? 'off' : ''}" title="${esc(tr(LANG[l].name))}">${LANG[l].short}</span>`).join('')}</span>`;
}
// Fiche carte, onglet Infos : toucher une langue montre le nom du set et l'image dans cette langue (demande de Jérémie, 05/12/2026).
// Le set garde son nom anglais quand il n'est jamais sorti dans cette langue (ex. Southern Islands, Legendary Collection).
function ficheLangChips(c, sel) {
  const ex = excluded();
  return `<span class="langs fc-langs" role="group" aria-label="${esc(tr('Langues'))}">${c.langs.map(l => `<button type="button" class="lg${ex.has(l) ? ' off' : ''}${l === sel ? ' on' : ''}" data-act="flang" data-key="${esc(c.key)}" data-v="${l}" title="${esc(LANG[l].name)}" aria-pressed="${l === sel}" aria-label="${esc(tr(LANG[l].name))}">${langFlag(l) || LANG[l].short}</button>`).join('')}</span>`;
}
function lineRow(c, muted) {
  const p = price(c);
  return `<a class="line ${muted ? 'muted' : ''}" href="#/carte/${encodeURIComponent(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span class="set2">${esc(setName(c.set))}</span><span class="meta">${esc(numLabel(c))} · ${esc(year(c.set))}${muted ? ' · ' + tr('langue exclue') : ''}${langChips(c)}</span></span><span class="px"><b class="num">${p != null ? eurC(p) : '—'}</b><span>${p != null ? (pf(c, 'low') > 0 ? 'dès ' + eur(pf(c, 'low')) : 'cote Cardmarket') : 'pas de cote'}</span>${cmGo(c)}</span></a>`;
}

/* Petite illustration de carte (premier lancement), rayures si l'image ne charge pas */
function art(key, w, h, rot, pos) {
  const c = BYKEY.get(key);
  const box = `width:${w}px;height:${h}px;flex:none;border-radius:5px;overflow:hidden;background:repeating-linear-gradient(135deg,#d9cde8 0 8px,#e6dcf0 8px 16px);box-shadow:0 6px 14px -8px rgba(0,0,0,.45);${rot ? `transform:rotate(${rot}deg);` : ''}${pos ? 'position:absolute;' + pos : ''}`;
  if (!c) return `<span style="${box}"></span>`;
  // Autres jeux : la miniature hébergée chez nous d'abord (sûre et légère), l'image officielle en secours
  const order = PKM ? imgOrder(c, prefLang(c)) : (DB.fullImage ? ['t', 'x'] : ['x']);
  return `<span style="${box}"><img src="${imgSrc(c, order[0], 'high')}" alt="" data-key="${esc(c.key)}" data-q="high" data-lang="${order[0]}" data-order="${order.join(',')}" style="width:100%;height:100%;object-fit:cover"></span>`;
}
/* ---------- Vérifier l'authenticité : guide repliable sur chaque fiche carte (textes écrits par nous) ---------- */
const AUTH_TIPS = {
  common: [
    ['Le prix et le vendeur', 'Une carte chère vendue très en dessous de sa cote, des photos de catalogue au lieu de vraies photos, un vendeur sans historique : prudence. Demande une photo du recto, du verso et de la tranche.'],
    ['La taille', 'Mesure avec une règle : la carte doit faire {size}. Un écart d’un millimètre ou plus est un mauvais signe.'],
    ['Le test de la lumière', 'Place la lampe de ton téléphone derrière la carte, dans le noir. Une vraie carte laisse passer peu de lumière, de façon régulière. Beaucoup de contrefaçons laissent passer presque toute la lumière, ou pas du tout.'],
    ['L’impression à la loupe', 'Avec une loupe (×10) ou le zoom de l’appareil photo : sur une vraie carte, les couleurs sont faites de petits points nets en rosace et le texte est bien net. Texte baveux, pixels visibles ou couleurs en aplat flou : suspect.'],
    ['Le texte et les symboles', 'Compare avec l’image de cette fiche : police, place des symboles, fautes d’orthographe, numéro de carte. Les contrefaçons se trompent souvent sur ces détails.'],
    ['Le toucher', 'Une contrefaçon est souvent trop brillante, trop lisse, trop souple ou au contraire cartonnée. Compare avec une carte commune du même jeu que tu sais authentique.']
  ],
  pkmVintage: [
    ['Le tampon et l’ombre', 'Set de Base anglais : l’Édition 1 et le tirage « sans ombre » n’ont pas d’ombre à droite de l’illustration. Une carte anglaise avec le tampon Édition 1 et l’ombre a un tampon rajouté. Dans les autres langues, dont le français, l’Édition 1 a déjà l’ombre : le « sans ombre » n’existe qu’en anglais.'],
    ['Le copyright et l’édition', 'La ligne en bas de la carte doit correspondre au tirage : © 1995, 96, 98, 99 sur l’Édition 1 et le « sans ombre » anglais, sans le 99 sur l’illimitée. Base Set 2, Legendary Collection et les sets suivants n’ont jamais eu d’Édition 1.'],
    ['Les fautes d’origine', 'Une faute de texte n’est pas forcément un signe de faux : certaines vraies cartes ont toutes la même faute (par exemple Électhor écrit « Élector » dans Fossile en français). Une faute que les vraies cartes n’ont pas est, elle, suspecte.']
  ],
  pkm: [
    ['La tranche', 'Regarde la tranche de près : la plupart des vraies cartes Pokémon ont une fine couche sombre au milieu de l’épaisseur. Beaucoup de contrefaçons sont blanches de part en part.'],
    ['Le dos', 'Le bleu du dos est nuancé, avec une Poké Ball nette. Un dos trop violet, trop foncé, délavé ou flou est un signe classique de contrefaçon.'],
    ['Le holo', 'Sur une vraie holo, l’effet brillant suit un motif précis à un endroit précis de la carte. Un holo partout, sans relief ou d’un motif inhabituel est suspect.']
  ],
  mtg: [
    ['La loupe, test n° 1 de Magic', 'Les vraies cartes Magic sont imprimées en petits points formant des rosaces, très visibles à la loupe, en particulier sur le dos (le cercle de couleurs). La plupart des contrefaçons ont une impression différente.'],
    ['Le sceau holo', 'Depuis 2014 (Magic 2015), les rares et les mythiques ont un petit sceau holographique ovale en bas de la carte. Il doit être bien brillant et changer avec la lumière.'],
    ['La tranche', 'Une vraie carte Magic a une fine couche sombre au cœur de l’épaisseur, visible sur la tranche.'],
    ['Les cartes anciennes', 'Pour les cartes très chères (Alpha, Beta, Unlimited…) : achète-les de préférence gradées, ou fais-les authentifier par une société de gradation avant de payer le prix fort.']
  ],
  ygo: [
    ['L’œil d’Anubis', 'Les vraies cartes Yu-Gi-Oh! (édition TCG) ont un petit sceau holographique en bas à droite, l’« œil d’Anubis ». Il doit être net, brillant et changer avec la lumière. Absent, plat ou terne : suspect.'],
    ['Le code de set', 'Sous l’illustration, le code (ex. LOB-EN001) doit correspondre au set et à la langue de la carte. Une mention « 1st Edition » mal placée ou dans la mauvaise police est un signe classique.'],
    ['La rareté', 'Compare le nom et la bordure avec la rareté annoncée : une « Ultra Rare » a le nom en lettres dorées, une « Secret Rare » un nom et une illustration scintillants en diagonale.']
  ],
  op: [
    ['Le code de la carte', 'En bas à droite, le code (ex. OP01-001) et la rareté doivent correspondre à cette fiche. Vérifie aussi le nom du set.'],
    ['Les versions parallèles', 'Les versions « parallèles » et « manga » sont les plus contrefaites. Compare l’illustration, le cadre et les reliefs avec l’image officielle de cette fiche.'],
    ['La finition', 'Les cartes rares ont une finition brillante ou texturée précise. Une carte rare toute lisse, ou brillante là où l’originale ne l’est pas, est suspecte.']
  ],
  graded: ['Carte gradée ?', 'Vérifie le numéro du certificat sur le site de la société (PSA, CGC, BGS) : la note, la carte et la photo doivent correspondre. Regarde aussi le boîtier : étiquette nette, pas de traces d’ouverture.']
};
/* Authenticité dans l'Analyse (17/12/2026, demande de Jérémie, maquette v2 validée) : une ligne « Vérifier l'authenticité »
   parmi les actions sous « Partager », qui ouvre 3 contrôles courts choisis pour la carte. La pastille « À vérifier » ne vient
   que d'un fait sûr (jamais d'une comparaison de la photo par l'IA, refusée le 27/11) : le dos reconnu par dos.js ne va pas
   avec la carte. Ne change jamais la note. Jamais « fausse ». */
const AUTH_COURT = {
  common: [['La lumière', 'Lampe du téléphone derrière la carte : peu de lumière, régulière.'], ['La loupe', 'Petits points nets en rosace, texte bien net.']],
  pkm: [['La tranche', 'Une fine couche sombre au milieu de l’épaisseur.'], ['Le dos', 'Bleu nuancé, Poké Ball nette, pas violet.']],
  pkmVintage: [['Le dos', 'Bleu nuancé, Poké Ball nette, pas violet.'], ['Le copyright', 'La ligne du bas doit aller avec le tirage (Édition 1 ou non).']],
  mtg: [['La loupe', 'Petits points en rosace, surtout sur le dos.'], ['Le sceau holo', 'Rares et mythiques depuis 2014 : brillant, il change avec la lumière.']],
  ygo: [['L’œil d’Anubis', 'Petit sceau holo en bas à droite, net et brillant.'], ['Le code de set', 'Sous l’illustration, il va avec le set et la langue.']],
  op: [['Le code', 'En bas à droite, code et rareté comme sur la fiche.'], ['La finition', 'Brillante ou texturée là où l’originale l’est.']]
};
function authCourt(c) {
  let two = (PKM && c && isVintage(c) ? AUTH_COURT.pkmVintage : AUTH_COURT[GAME]) || AUTH_COURT.common;
  if (PKM && c && c.set && c.set.reg === 'ja') two = two.map(x => x[0] === 'Le dos' ? ['Le dos', 'Net et aux couleurs franches, ni pâle ni flou.'] : x); // le dos japonais n'est pas le dos bleu habituel
  return [...two, ['Le texte', c ? F('Police, symboles et n° {0} comme sur la fiche.', numLabel(c)) : F('Police, symboles et numéro comme sur la fiche.')]];
}
// Dos lu sur la photo du verso (dos.js) : 'jp', 'en' ou null. Écart de 0,18 au moins entre les deux dos de référence : sur 31 dos
// d'annonces eBay (14 japonais, 17 français), les japonais ont tous 0,24 d'écart ou plus et aucun dos n'a été pris pour l'autre.
const CTR_DOS = new Map();
const ctrDosSorte = d => !d ? null : d.jp - d.en >= 0.18 ? 'jp' : d.en - d.jp >= 0.18 ? 'en' : null;
function ctrAuthSignal() {
  if (!PKM || !window.CallItDos || !CallItDos.parDos) return null;
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.set) return null;
  const img = CTR.side === 'verso' ? CTR.img : (CTR.faces.verso || {}).img; if (!img) return null;
  const r = CTR_DOS.get(img);
  if (r === undefined) {
    CTR_DOS.set(img, 'wait');
    const im = new Image();
    im.onload = () => { let d = null; try { if (CallItDos.score(im) >= CallItDos.SEUIL) d = CallItDos.parDos(im); } catch (e) { d = null; } CTR_DOS.set(img, d); if (ctrDosSorte(d) && document.querySelector('.ctr-actions')) render(); };
    im.onerror = () => CTR_DOS.set(img, null);
    im.src = ctrSrc(img);
    return null;
  }
  const k = ctrDosSorte(r === 'wait' ? null : r); if (!k) return null;
  const own = collection.find(it => it.key === c.key), lang = CTR.lang || (own && own.lang) || '';
  // Carte d'un set international : son dos est toujours le dos bleu habituel, quelle que soit la langue
  if (k === 'jp' && c.set.reg === 'en') return { t: 'Dos japonais sur une carte non japonaise', d: 'Cette carte n’existe pas en japonais : son dos devrait être le dos bleu habituel.' };
  // Carte japonaise récente (le vieux dos japonais n'est pas connu de dos.js) : seulement si l'exemplaire est dit japonais
  if (k === 'en' && c.set.reg === 'ja' && lang === 'ja' && (c.set.date || '0') >= '2002') return { t: 'Dos international sur une carte japonaise', d: 'Les cartes japonaises récentes ont leur propre dos.' };
  return null;
}
function ctrAuth() {
  const c = CTR.key && BYKEY.get(CTR.key), sig = ctrAuthSignal(), d = document.createElement('dialog'); d.className = 'sheet';
  const lien = PKM ? `<a href="${guideHref('fausse-carte')}">${F('Comment vérifier')} ›</a>` : c ? `<a href="#/carte/${encodeURIComponent(c.key)}">${F('Comment vérifier')} ›</a>` : '';
  d.innerHTML = `<form class="sheet-in au-sheet" method="dialog"><b style="font-size:var(--t-l)">${F('Vérifier l’authenticité')}</b>
    ${sig ? `<div class="au-sig"><b>${F(sig.t)}</b><span class="small">${F(sig.d)}</span></div>` : ''}
    <ul class="au-l">${authCourt(c).map(([t, x]) => `<li><b>${F(t)}</b><span class="small">${F(x)}</span></li>`).join('')}</ul>
    <div class="au-f"><span class="small">${F('Des indices, pas une preuve.')}</span>${lien}</div>
    <div class="btns"><button class="btn" value="ok">${F('Fermer')}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
}
/* ---------- Centrage : photo de la carte, 8 traits (bords extérieurs et cadre intérieur), rapports et note PSA possible.
   La photo reste dans le navigateur : rien n'est envoyé. ---------- */
const CTR = { img: null, side: 'recto', sel: 0, L: null, key: '', faces: {}, okd: new Set(), _t: 'cls', tm: '',
  // Type de carte : choisi par la personne pour cette carte, sinon déduit de la carte reconnue (e-Card → bordures e-Card, 30/11/2026)
  get type() { if (this.tm && (this.tm === this.key || !this.key)) return this._t; const f = finitionCarte(this.key && BYKEY.get(this.key)); return f && f.ecard ? 'ecard' : f && f.rgb ? 'rgb' : f && f.bande ? 'bande' : this.tm && this.tm !== '*' ? 'cls' : this._t; }, // un choix fait pour une autre carte (e-Card) ne s'applique plus (01/12/2026 : Célébrations CC002 mesurée en e-Card)
  set type(v) { this._t = v; this.tm = this.key || '*'; } }; // okd : photos dont les contours ont été validés // faces : la mesure de l'autre face, gardée pendant qu'on mesure celle-ci
// Seuils PSA (côté le plus large toléré) : recto puis verso
const PSA_CTR = [[10, 55, 75], [9, 60, 90], [8, 65, 90], [7, 70, 90], [6, 80, 90], [5, 85, 90], [4, 85, 90], [3, 90, 90], [2, 90, 90], [1, 100, 100]];
/* Carte courbée ? (courbure.js) : CTR.courbe = { k, v } pour la photo affichée ; courbeIgn = photos dont la personne a choisi
   d'ignorer le centrage ; courbeNon = photos dont elle dit qu'elles sont bien à plat (la question ne revient plus). */
CTR.courbeIgn = new Set(); CTR.courbeNon = new Set();
// Dernier relevé de chaque photo (recto, verso) : l'Analyse dit « centrage approximatif » pour une face repérée courbée (29/11)
CTR.courbeDe = new Map(); CTR.courbeCale = new Set();
// 18/12 : « Carte courbée ? » retiré à la demande de Jérémie (trop de fausses alertes) : rien n'est relevé ni appliqué en silence.
const CTR_COURBE_ACTIF = false;
const ctrCourbeDe = img => { if (!CTR_COURBE_ACTIF) return null; const r = img && CTR.courbeDe.get(img); return r && r.v && r.v.courbe && !CTR.courbeNon.has(img) ? r : null; };
// Parcours « Scanner une carte » : l'écran des contours n'est pas montré, on relève donc la courbure de chaque face validée ici
CTR.courbeVu = new Set();
function ctrCourbeLance(img, L, side) {
  if (!CTR_COURBE_ACTIF || !img || !L || !window.CallItCourbure || CTR.courbeDe.has(img) || CTR.courbeVu.has(img)) return; CTR.courbeVu.add(img);
  CallItCourbure.pour(img, L.slice(), { sansBord: CTR.type === 'full' && side === 'recto' }).then(r => { if (!r) return; CTR.courbeDe.set(img, r); if (r.v && r.v.courbe) render(); }).catch(() => {});
}
const ctrCourbeIgn = img => !!(CTR_COURBE_ACTIF && img && CTR.courbeIgn.has(img));
let ctrCourbeT = 0;
function ctrCourbeMaj() {
  if (!CTR_COURBE_ACTIF || !CTR.img || !CTR.L || !window.CallItCourbure) return;
  // Pendant que la carte vole jusqu'au centrage (redresse-anim.js), ce calcul lourd figeait le vol : il attend qu'elle soit posée
  if (window.CallItRedresseAnim && CallItRedresseAnim.enVol && CallItRedresseAnim.enVol()) { CTR.courbeEnCours = true; clearTimeout(ctrCourbeT); ctrCourbeT = setTimeout(ctrCourbeMaj, 80); return; }
  const k = CTR.img.length + ':' + CTR.img.slice(-40) + ':' + CTR.L.map(v => Math.round(v * 2)).join(',');
  if (CTR.courbe && CTR.courbe.k === k) { if (CTR.courbe.fait) CTR.courbeEnCours = false; return; }
  const img = CTR.img; CTR.courbe = { k, img, v: null }; CTR.courbeEnCours = true;
  const finCalcul = () => { if (CTR.courbe && CTR.courbe.k === k) { CTR.courbe.fait = true; CTR.courbeEnCours = false; } };
  CallItCourbure.pour(img, CTR.L.slice(), { sansBord: CTR.type === 'full' && CTR.side === 'recto' }).finally(() => setTimeout(finCalcul, 0)).then(r => { if (CTR.courbe && CTR.courbe.k === k) { CTR.courbe.v = r && r.v; CTR.courbe.m = r && r.m; CTR.courbe.z = r && r.z; if (r) CTR.courbeDe.set(img, r);
    // Trait posé à côté de la vraie limite sur tout un côté : on le recale une fois, avant « Valider les contours » (29/11)
    const dc = r && r.z && r.z.decal; if (dc && Object.keys(dc).length && CTR.img === img && !CTR.okd.has(img) && !CTR.courbeCale.has(img)) { CTR.courbeCale.add(img); Object.entries(dc).forEach(([i, d]) => { CTR.L[+i] = Math.round((CTR.L[+i] + d) * 100) / 100; }); render(); return; } if (r && r.v && r.v.courbe && CTR.img === img) render(); } });
}
// Ce que l'appli a vraiment relevé : le cadre (ou le bord) tracé en pointillé rouge sur la photo, à côté du trait droit
const CTR_COTE_NOM = { l: 'Le bord gauche', r: 'Le bord droit', t: 'Le bord du haut', b: 'Le bord du bas' };
function ctrCourbeVu(c = CTR.courbe, img = CTR.img) {
  if (!c || (c.img && c.img !== img) || !c.v || !c.v.courbe || !c.m || CTR.courbeNon.has(img)) return null;
  const sides = c.v.cotes.flatMap(k => k === 'sx' ? ['l', 'r'] : k === 'sy' ? ['t', 'b'] : [k]).filter((k, i, a) => a.indexOf(k) === i);
  const pire = c.v.cotes.filter(k => c.m[k] && c.m[k].bord).sort((a, b) => Math.abs(c.m[b].bord.sag) - Math.abs(c.m[a].bord.sag))[0];
  return { sides, pire, mm: pire ? Math.abs(c.m[pire].bord.sag) / 100 * 63 : null, m: c.m };
}
function ctrCourbeTrace() {
  const V = ctrCourbeVu(); if (!V) return '';
  const vert = k => k === 'l' || k === 'r';
  // Demande de Jérémie (29/11) : contourner en pointillé rouge les zones entre le trait droit et le vrai cadre (ou le vrai
  // bord), là où la couleur de la bordure dépasse ou rentre. Courbe = parabole ajustée sur les points relevés (pas de zigzag).
  const IDX = { l: [0, 1], r: [3, 2], t: [4, 5], b: [7, 6] };
  const pl = V.sides.map(k => { const P = V.m[k] && V.m[k].pts; if (!P || !CTR.L) return ''; const cad = !!P.cadre, serie = P.cadre || P.bord; if (!serie) return '';
    const ref = CTR.L[IDX[k][cad ? 1 : 0]], pt = (t, v) => vert(k) ? `${v.toFixed(2)},${t.toFixed(2)}` : `${t.toFixed(2)},${v.toFixed(2)}`;
    const pts = [...P.t.map((t, i) => pt(t, serie[i])), pt(P.t[P.t.length - 1], ref), pt(P.t[0], ref)].join(' ');
    return `<polygon points="${pts}"/>`; }).join('');
  let pill = '';
  if (V.pire && V.mm) { const P = V.m[V.pire].pts, i = P.t.length >> 1, s2 = P.cadre || P.bord; if (s2) {
    const x = vert(V.pire) ? s2[i] : P.t[i], y = vert(V.pire) ? P.t[i] : s2[i];
    pill = `<span class="ctr-courbe-pill" style="left:${x}%;top:${y}%">${V.mm.toLocaleString(LOCALE, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} mm</span>`; } }
  // Zones relevées pixel par pixel (coins et intérieur compris) ; les surfaces lissées restent en secours
  const z = CTR.courbe && CTR.courbe.z;
  return `${z && z.url ? `<img class="ctr-courbe-zones" src="${z.url}" alt="">${z.svg || ''}` : `<svg class="ctr-courbe-trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${pl}</svg>`}`; // la mesure en mm est dans l'encadré (05/12), plus de pastille sur la photo
}
function ctrCourbeBloc() {
  ctrCourbeMaj();
  const c = CTR.courbe, img = CTR.img;
  if (ctrCourbeIgn(img)) return ''; // le résultat montre déjà « non compté » (ctrVerdict)
  if (!c || c.img !== img || !c.v || !c.v.courbe || CTR.courbeNon.has(img)) return '';
  /* 05/12 (Jérémie : « pas top encore ») : sur la photo entière, les zones font 1 à 3 pixels et ne se voient pas. L'encadré
     montre donc une loupe sur le bord qui se bombe le plus, avec les mêmes zones et les mêmes traits, sans déformation.
     Bloc calme (« du texte de partout ») : titre et mesure, la loupe avec sa légende, les choix. Rien d'autre. */
  const V = ctrCourbeVu(), mm = V && V.mm ? V.mm.toLocaleString(LOCALE, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : '';
  const pourquoi = mm ? F('{0} se bombe de {1} mm : le centrage risque d’être faux.', F(CTR_COTE_NOM[V.pire]), mm) : F('La bordure n’a pas la même épaisseur près des coins qu’au milieu : le centrage risque d’être faux.');
  const lp = ctrCourbeLoupe(c, V), vert = V && (V.pire === 'l' || V.pire === 'r');
  // 11/12/2026 (Jérémie : « beaucoup trop d'info ») : replié sur une ligne, on l'ouvre pour voir la loupe et les choix
  return `<details class="panel ctr-courbe${vert ? ' vert' : ''}"${CTR.courbeOuvert ? ' open' : ''}><summary class="ctr-courbe-tete"><h2 class="h2">${F('Carte courbée ?')}</h2>${mm ? `<span class="ctr-courbe-mm">${mm} mm</span>` : ''}<span class="ctr-courbe-voir">${F('Voir')}</span></summary>
    <div class="ctr-courbe-corps">${lp || `<p class="small" style="margin:0">${pourquoi}</p>`}<div class="stack" style="gap:10px">
    <div class="ctr-courbe-choix"><label class="btn small primary">${icon('camera', 16)} ${F('Refaire la photo')}<input type="file" accept="image/*" capture="environment" class="sr" id="ctrfile3"></label><span class="small">${F('dans un toploader ou sous une vitre')}</span></div>
    <div class="ctr-courbe-choix"><button class="btn small soft" data-act="ctrcourbeign">${F('Ignorer le centrage')}</button><button class="btn small soft" data-act="ctrcourbenon">${F('Elle est bien plate')}</button></div></div></div></details>`;
}
// Loupe sur le côté qui se bombe le plus : un tiers du côté autour du point le plus écarté, à l'échelle réelle de la photo
function ctrCourbeLoupe(c, V) {
  const z = c && c.z, L = CTR.L, ar = CTR.ar || 0.72; if (!z || !z.svg || !V || !V.pire || !L) return '';
  const k = V.pire, vert = k === 'l' || k === 'r', P = V.m[k] && V.m[k].pts, serie = P && (P.cadre || P.bord); if (!serie) return '';
  const IDX = { l: [0, 1], r: [3, 2], t: [4, 5], b: [7, 6] }, ref = L[IDX[k][P.cadre ? 1 : 0]];
  let iw = 0; serie.forEach((v, i) => { if (Math.abs(v - ref) > Math.abs(serie[iw] - ref)) iw = i; });
  const [a0, a1] = vert ? [L[5], L[6]] : [L[1], L[2]], /* entre les coins (05/12, « c'est quoi à droite ? » : le coin et le côté voisin embrouillaient) */ len = (a1 - a0) / 3, mid = Math.min(a1 - len / 2, Math.max(a0 + len / 2, P.t[iw]));
  const [b0, b1] = [L[IDX[k][0]], L[IDX[k][1]]].sort((x, y) => x - y), pad = (b1 - b0) * 0.9;
  // en % de la photo : x0..x1, y0..y1
  const [x0, x1, y0, y1] = vert ? [b0 - pad, b1 + pad, mid - len / 2, mid + len / 2] : [mid - len / 2, mid + len / 2, b0 - pad, b1 + pad];
  const cw = x1 - x0, ch = y1 - y0, ratio = (cw * ar) / ch;
  const tr = `<svg class="ctr-courbe-zones" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${L.map((v, i) => { const h = i >= 4, col = [1, 2, 5, 6].includes(i) ? '#18a35a' : '#2f6fe0';
    return h ? `<line x1="0" x2="100" y1="${v}" y2="${v}" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` : `<line y1="0" y2="100" x1="${v}" x2="${v}" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; }).join('')}</svg>`;
  return `<figure class="ctr-loupe" style="aspect-ratio:${ratio.toFixed(3)}"><span style="width:${(10000 / cw).toFixed(2)}%;height:${(10000 / ch).toFixed(2)}%;left:${(-x0 / cw * 100).toFixed(2)}%;top:${(-y0 / ch * 100).toFixed(2)}%"><img src="${ctrSrc(CTR.img)}" alt="">${z.svg}${tr}</span><figcaption>${ctrCourbeLegende()}</figcaption></figure>`;
}
// Légende des zones (29/11, idée de Jérémie) : en trop en rouge, manquante en orange
const ctrCourbeLegende = () => `<span class="ctr-courbe-leg small"><span><i class="trop"></i>${F('Bordure en trop')}</span><span><i class="manque"></i>${F('Bordure manquante')}</span></span>`;
// Ligne Centrage de l'Analyse pour une face repérée courbée : ce qui se bombe, et de combien (mêmes chiffres que l'encadré)
function ctrCourbeTxt(r, T2 = F) {
  const V = ctrCourbeVu(r, null), mm = V && V.mm ? V.mm.toLocaleString(LOCALE, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : '';
  return mm ? T2('{0} se bombe de {1} mm, la bordure dépasse ou rentre par endroits.', T2(CTR_COTE_NOM[V.pire]), mm)
    : T2('La bordure n’a pas la même épaisseur près des coins qu’au milieu.');
}
// Dans la ligne Centrage dépliée : la photo avec les zones rouges et leur explication
function ctrCourbeMini(img, L) {
  const r = ctrCourbeDe(img); if (!r || !r.z || !r.z.url) return '';
  // Les traits de la mesure (bleu = bord de la carte, vert = début du dessin), comme sur l'écran des contours
  const tr = Array.isArray(L) && L.length === 8 ? `<svg class="ctr-courbe-zones" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${L.map((v, i) => { const h = i >= 4, c = [1, 2, 5, 6].includes(i) ? '#18a35a' : '#2f6fe0';
    return h ? `<line x1="0" x2="100" y1="${v}" y2="${v}" stroke="${c}" stroke-width="1" stroke-opacity=".8" vector-effect="non-scaling-stroke"/>` : `<line y1="0" y2="100" x1="${v}" x2="${v}" stroke="${c}" stroke-width="1" stroke-opacity=".8" vector-effect="non-scaling-stroke"/>`; }).join('')}</svg>` : '';
  return `<span class="ctr-courbe-mini"><span><img src="${esc(ctrSrc(img))}" alt=""><img class="ctr-courbe-zones" src="${r.z.url}" alt="">${r.z.svg || ''}${tr}</span><span class="stack" style="gap:4px">${ctrCourbeLegende()}<span class="small">${F('Pour un centrage exact, refais la photo dans un toploader ou sous une vitre.')}</span></span></span>`;
}
const CTR_NAMES = ['Bord gauche', 'Cadre gauche', 'Cadre droit', 'Bord droit', 'Bord haut', 'Cadre haut', 'Cadre bas', 'Bord bas'];
/* Mew RGB du 30e anniversaire (24/12/2026) : le cadre est fait de deux traits décalés, un blanc et un coloré (vert sur la rouge,
   bleu sur la verte, rouge sur la bleue). La recherche habituelle s'arrêtait au blanc à gauche et au coloré à droite : gauche/droite
   faussé de 6 points en moyenne. TAG compare le blanc au blanc sur les côtés et le coloré au coloré en haut et en bas (vérifié sur
   les scans et les chiffres de ses rapports publics). L'écart entre les deux traits est fixe : on cherche les deux ensemble, dans
   des tranches le long de chaque côté, et on garde la position sur laquelle le plus de tranches tombent d'accord.
   Position des traits, en part de la largeur de la carte, depuis le côté extérieur du trait suivi : b = blanc, c = coloré, t = là où
   l'on pose le trait. Le bord de la carte est repris aussi : ses paillettes font des sauts plus francs que lui, et le trait blanc se posait
   jusqu'à un demi-millimètre trop loin. Renvoie les 8 traits en %, ou null si le cadre n'est pas sûr (dos, reflet, photo trop petite). */
const RGB_CADRE = [ // gauche, droite, haut, bas
  { b: [0, 0.0064], c: [0.0113, 0.0161], t: 0.0032 }, { b: [0, 0.0051], c: [-0.012, -0.0062], t: 0.0026 },
  { b: [-0.0009, 0.0016], c: [0.0016, 0.0067], t: -0.0009 }, { b: [0.0064, 0.0081], c: [-0.0009, 0.0064], t: -0.0009 }];
function ctrCadreRGB(d, W, H, ox, oy) {
  const LC = ox[1] - ox[0], HC = oy[1] - oy[0], N = 24, bords = [], cadre = []; if (LC < 300) return null;
  // Couleur du fond de la carte (juste à l'intérieur du bord) : elle dit la couleur du trait
  const f = [0, 0, 0]; for (let y = Math.round(oy[0] + HC * 0.2); y < oy[0] + HC * 0.8; y += 3) for (const x of [ox[0] + LC * 0.012, ox[1] - LC * 0.012]) { const o = (y * W + Math.round(x)) * 4; for (let k = 0; k < 3; k++) f[k] += d[o + k]; }
  const fond = f.indexOf(Math.max(...f)), trait = (fond + 1) % 3;
  for (let ci = 0; ci < 4; ci++) {
    const vert = ci < 2, dir = ci % 2 ? -1 : 1, o = (vert ? ox : oy)[ci % 2] - (dir < 0 ? 1 : 0), G = RGB_CADRE[ci], lim = vert ? W : H, a0 = (vert ? oy : ox)[0], lg = vert ? HC : LC, K = Math.round(LC * 0.105), vus = [];
    // Bord de la carte : le plus grand écart de couleur entre ce qui est juste dehors et juste dedans, sur 1 % de la largeur de chaque côté
    const e = [], E = Math.round(LC * 0.018), F1 = Math.max(3, Math.round(LC * 0.01));
    for (let j = 0; j < N; j++) {
      const y0 = Math.round(a0 + lg * (0.12 + 0.76 * j / N)), n = Math.max(8, Math.round(lg * 0.02)), P = [];
      for (let k = -E - F1; k < E + F1; k++) { const q = o + dir * k; if (q < 0 || q >= lim) { P.push(null); continue; } const m = [0, 0, 0]; for (let v = y0; v < y0 + n; v++) { const i = (vert ? v * W + q : q * W + v) * 4; m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; } P.push(m.map(x => x / n)); }
      const moyP = (u, v) => { const l = P.slice(u, v).filter(Boolean); return l.length > 1 ? [0, 1, 2].map(k => l.reduce((x, y) => x + y[k], 0) / l.length) : null; };
      let best = null; for (let k = -E; k <= E; k++) { const u = moyP(k + E, k + E + F1), v = moyP(k + E + F1, k + E + 2 * F1); if (!u || !v) continue; const g = Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); if (!best || g > best.g) best = { g, k }; }
      if (best) e.push(best.k);
    }
    e.sort((x, y) => x - y); const eb = e.length ? e[e.length >> 1] : 0; bords.push(dir > 0 ? o + eb : o + 1 - eb);
    for (let j = 0; j < N; j++) {
      const y0 = Math.round(a0 + lg * (0.12 + 0.76 * j / N)), n = Math.max(8, Math.round(lg * 0.02)), B = [0], C = [0];
      for (let k = 0; k <= K; k++) {
        const q = o + dir * k, bl = [], co = []; if (q < 0 || q >= lim) return null;
        for (let v = y0; v < y0 + n; v++) { const i = (vert ? v * W + q : q * W + v) * 4; bl.push(Math.min(d[i], d[i + 1], d[i + 2])); co.push(d[i + trait] - d[i + fond]); }
        bl.sort((x, y) => x - y); co.sort((x, y) => x - y);
        B.push(B[k] + bl[Math.floor(n * 0.3)]); C.push(C[k] + co[n >> 1]); // blanc : le 30e centile, les paillettes ne sont jamais blanches partout
      }
      const moy = (S, a, b) => { a = Math.max(0, a); b = Math.min(K, Math.max(b, a + 1)); return (at(S, b) - at(S, a)) / (b - a); };
      const at = (S, p) => { const i = Math.min(K, Math.floor(p)); return S[i] + (S[i + 1] - S[i]) * (p - i); };
      const relief = (S, a, [u, v]) => { const g = LC * 0.003; return moy(S, a + u * LC, a + v * LC) - Math.max(moy(S, a + u * LC - g * 1.6, a + u * LC - g * 0.4), moy(S, a + v * LC + g * 0.4, a + v * LC + g * 1.6)); };
      let best = null;
      for (let a = eb + LC * 0.017; a < eb + LC * 0.062; a += 0.5) {
        const w = relief(B, a, G.b), c = relief(C, a, G.c), sc = w + c;
        if (!best || sc > best.sc) best = { a, sc };
      }
      if (best && best.sc > 18) vus.push(best.a);
    }
    const tol = Math.max(1.5, LC * 0.0028); let gr = []; for (const a of vus) { const g = vus.filter(x => Math.abs(x - a) <= tol); if (g.length > gr.length) gr = g; }
    if (gr.length < N * 0.4) return null;
    const p = gr.reduce((x, y) => x + y, 0) / gr.length + G.t * LC; cadre.push(dir > 0 ? o + p : o + 1 - p);
  }
  return [bords[0], cadre[0], cadre[1], bords[1]].map(v => v / W * 100).concat([bords[2], cadre[2], cadre[3], bords[3]].map(v => v / H * 100));
}
function ctrDetect(img, hint, type = CTR.type) {
  // Bords de la carte : saut le plus net près de chaque bord de la photo. Si la photo sort du calage (hint), on sait
  // à peu près où tombent les bords : on cherche seulement autour, pour ne pas se faire piéger par le fond.
  // Cadre : couleur de la bordure prise juste à l'intérieur du bord, puis on avance vers le centre jusqu'à ce que
  // la couleur change franchement (fin de la bordure jaune, argentée…). Point de départ, à ajuster à la main.
  const W = Math.min(1200, img.naturalWidth), H = Math.round(img.naturalHeight * W / img.naturalWidth), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
  const lum = (x, y) => { const i = (y * W + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
  const col = new Float32Array(W), row = new Float32Array(H);
  for (let y = Math.round(H * 0.25); y < H * 0.75; y += 2) for (let x = 1; x < W; x++) col[x] += Math.abs(lum(x, y) - lum(x - 1, y));
  for (let x = Math.round(W * 0.25); x < W * 0.75; x += 2) for (let y = 1; y < H; y++) row[y] += Math.abs(lum(x, y) - lum(x, y - 1));
  // Couleur moyenne de chaque colonne / ligne (bande du milieu)
  const prof = (n, m, idx) => { const P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = Math.round(m * 0.3); j < m * 0.7; j += 2) { const o = idx(i, j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; } return P; };
  const colC = prof(W, H, (x, y) => y * W + x), rowC = prof(H, W, (y, x) => y * W + x);
  const peak = (p, a, b) => { a = Math.round(a); b = Math.round(b); let best = a, v = -1; for (let i = Math.max(1, a); i < Math.min(p.length, b); i++) if (p[i] > v) { v = p[i]; best = i; } return best; };
  // ancien repère du cadre (premier saut net), gardé en secours
  const first = (p, a, b, dir) => { a = Math.round(a); b = Math.round(b); let mx = 0; for (let i = a; i <= b; i++) mx = Math.max(mx, p[i] || 0); const srt = [...p.slice(a, b + 1)].sort((x, y) => x - y); const th = Math.max(mx * 0.12, (srt[srt.length >> 1] || 0) * 4); const idx = dir > 0 ? [...Array(b - a + 1).keys()].map(k => a + k) : [...Array(b - a + 1).keys()].map(k => b - k); for (const i of idx) if ((p[i] || 0) >= th) { let best = i; for (let j = i; Math.abs(j - i) <= 3; j += dir) if ((p[j] || 0) > (p[best] || 0)) best = j; return best; } return dir > 0 ? a : b; };
  const inner = (P, o, dir, span) => {
    const cd = (i, c) => Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]);
    const s0 = o + dir * Math.max(2, Math.round(span * 0.008)), s1 = o + dir * Math.round(span * 0.02); let c = [0, 0, 0], k = 0;
    for (let i = Math.min(s0, s1); i <= Math.max(s0, s1); i++) { c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; k++; }
    c = c.map(x => x / k); let sd = 0; for (let i = Math.min(s0, s1); i <= Math.max(s0, s1); i++) sd = Math.max(sd, cd(i, c));
    const th = Math.max(28, sd * 2.5);
    // Bord flou (carte tenue en main, Gengar du 29/11/2026) : la bordure fonce un peu avant le cadre et le premier
    // changement tombait dans le jaune. On prend le milieu de la transition : là où la couleur a fait la moitié du
    // chemin entre la bordure et ce qui suit, un peu plus loin.
    for (let i = s1; Math.abs(i - o) < span * 0.15; i += dir) if (cd(i, c) > th && cd(i + dir, c) > th && cd(i + 2 * dir, c) > th) {
      const a = i + dir * Math.round(span * 0.012), b = i + dir * Math.round(span * 0.02); let c2 = [0, 0, 0], k2 = 0;
      for (let j = Math.min(a, b); j <= Math.max(a, b); j++) if (j >= 0 && j * 3 + 2 < P.length) { c2[0] += P[j * 3]; c2[1] += P[j * 3 + 1]; c2[2] += P[j * 3 + 2]; k2++; }
      if (!k2) return i; c2 = c2.map(x => x / k2); const half = Math.hypot(c2[0] - c[0], c2[1] - c[1], c2[2] - c[2]) / 2;
      if (half <= th) return i;
      for (let j = i; Math.abs(j - i) <= span * 0.012; j += dir) if (cd(j, c) >= half) return j;
      return i;
    }
    return null;
  };
  // Bordure holo / dorée : les paillettes brouillent la couleur de la bordure. On prend le changement de couleur
  // le plus franc (moyenné sur toute la bande) entre 2,5 % et 15 % : c'est le cadre de l'illustration et du texte.
  const holo = (P, o, dir, span, part = 0.6, lo = 0.03, hi = 0.15) => {
    const avg = (a, b) => { let r = 0, g2 = 0, bb = 0, k = 0; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) { r += P[i * 3]; g2 += P[i * 3 + 1]; bb += P[i * 3 + 2]; k++; } return [r / k, g2 / k, bb / k]; };
    const w = Math.max(2, Math.round(span * 0.006)), V = [];
    for (let i = o + dir * Math.round(span * lo); Math.abs(i - o) < span * hi; i += dir) { const a = avg(i - dir * w, i - dir), b = avg(i, i + dir * (w - 1)); V.push([i, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])]); }
    if (!V.length) return null; const mx = Math.max(...V.map(v => v[1]));
    // le premier saut franc en partant du bord (le cadre peut commencer par une barre de nom moins contrastée)
    for (let k = 0; k < V.length; k++) if (V[k][1] >= mx * part) { while (k + 1 < V.length && V[k + 1][1] > V[k][1]) k++; return V[k][0]; }
    return null;
  };
  // Photo redressée (hint) : le calage a posé le cadre près du bord de la carte. Parmi les sauts nets à ±2,5 %, la force compte
  // moins que la proximité de ce cadre (poids qui baisse vite avec la distance) : le plus fort pouvait être le bord d'un carton noir ou d'une toploader juste à côté,
  // ou le liseré doré d'une full art (Mew RGB du 29/11/2026 : bleu sur le fond noir, centrage 1/5).
  const proche = (p, c, w) => { const a = Math.max(1, Math.round(c - w)), b = Math.min(p.length - 2, Math.round(c + w)); let mx = 0; for (let i = a; i <= b; i++) mx = Math.max(mx, p[i]);
    let best = peak(p, c - w, c + w), sm = -1; for (let i = a; i <= b; i++) if (p[i] >= mx * 0.4 && p[i] >= p[i - 1] && p[i] >= p[i + 1]) { const sc = p[i] * Math.exp(-Math.abs(i - c) / (w * 0.5)); if (sc > sm) { sm = sc; best = i; } } return best; };
  const outer = (p, n, h) => { const w = n * 0.025; return h ? [proche(p, h / 100 * n, w), proche(p, (1 - h / 100) * n, w)] : [peak(p, 1, n * 0.2), peak(p, n * 0.8, n - 1)]; };
  // Dos Pokémon classique (bordure bleu foncé) : le tourbillon qui touche le cadre est bleu lui aussi,
  // la recherche « couleur différente de la bordure » s'arrêtait dans le dessin (dos du Noctali et du Gengar, 29/11/2026).
  // Le bord du cadre y est une droite nette : on prend le saut de couleur moyenné sur toute la bande, comme pour une bordure holo.
  const ox = outer(col, W, hint && hint.x), oy = outer(row, H, hint && hint.y);
  const bord = (P, o, dir, span) => { let r = 0, g2 = 0, bb = 0, k = 0; for (let i = o + dir * Math.max(2, Math.round(span * 0.008)); Math.abs(i - o) <= span * 0.02; i += dir) { r += P[i * 3]; g2 += P[i * 3 + 1]; bb += P[i * 3 + 2]; k++; } return k ? [r / k, g2 / k, bb / k] : [0, 0, 0]; };
  const marine = c => c[2] > c[0] + 25 && c[2] > c[1] + 10 && c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 110;
  const dos = [[colC, ox, 1, 0], [colC, ox, -1, 1], [rowC, oy, 1, 0], [rowC, oy, -1, 1]].filter(([P, o, dir, j]) => marine(bord(P, o[j] - (dir < 0 ? 1 : 0), dir, o[1] - o[0]))).length >= 3; // 3 côtés sur 4 : un bord mal trouvé ne fait pas rater le dos
  const nette = type === 'holo' || type === 'ecard' || dos;
  /* Fine bande d'une seule couleur (type « bande ») : chaque côté est coupé en 12 tranches. Dans chaque tranche, la couleur
     de chaque ligne est la médiane de ses points (le petit texte du copyright et les paillettes n'y pèsent pas). Une tranche
     compte si sa couleur au bord est celle de la bande (médiane de toutes les tranches des 4 côtés) : là où l'illustration
     recouvre la bande, elle est écartée. La largeur du côté est celle du plus grand groupe de tranches d'accord entre elles. */
  const bandeFine = () => {
    const N = 12, med3 = (xs, ys) => { const n = xs.length, R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n); for (let k = 0; k < n; k++) { const o = (ys[k] * W + xs[k]) * 4; R[k] = d[o]; G[k] = d[o + 1]; B[k] = d[o + 2]; } R.sort(); G.sort(); B.sort(); const m = n >> 1; return [R[m], G[m], B[m]]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lumc = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    const cotes = [[true, ox[0], 1, ox[1] - ox[0], oy], [true, ox[1] - 1, -1, ox[1] - ox[0], oy], [false, oy[0], 1, oy[1] - oy[0], ox], [false, oy[1] - 1, -1, oy[1] - oy[0], ox]], T = [];
    cotes.forEach(([vert, o, dir, span, lg], ci) => {
      const a0 = lg[0] + (lg[1] - lg[0]) * 0.1, pas = (lg[1] - lg[0]) * 0.8 / N, lim = vert ? W : H, K0 = Math.round(span * 0.025), K1 = Math.round(span * 0.15);
      for (let j = 0; j < N; j++) {
        const along = []; for (let v = Math.round(a0 + j * pas); v < a0 + (j + 1) * pas; v += 2) along.push(v);
        const P = []; for (let k = -K0; k <= K1; k++) { const q = o + dir * k; if (q < 0 || q >= lim) { P.push(null); continue; } const qs = along.map(() => q); P.push(vert ? med3(qs, along) : med3(along, qs)); }
        // bord de la carte dans cette tranche : le saut de clarté le plus net autour du trait blanc
        let k0 = K0, g0 = -1; for (let i = 1; i < 2 * K0; i++) if (P[i - 1] && P[i + 1]) { const g = Math.abs(lumc(P[i + 1]) - lumc(P[i - 1])); if (g > g0) { g0 = g; k0 = i; } }
        const s0 = k0 + Math.max(2, Math.round(span * 0.008)), s1 = k0 + Math.max(4, Math.round(span * 0.018)); let c = [0, 0, 0], n = 0;
        for (let i = s0; i <= s1; i++) if (P[i]) { c[0] += P[i][0]; c[1] += P[i][1]; c[2] += P[i][2]; n++; }
        if (!n) continue; c = c.map(x => x / n); T.push({ ci, P, k0, s1, c, span });
      }
    });
    if (T.length < 16) return null;
    const mc = i => { const v = T.map(t => t.c[i]).sort((a, b) => a - b); return v[v.length >> 1]; }, ref = [mc(0), mc(1), mc(2)], out = [];
    for (let ci = 0; ci < 4; ci++) {
      const ws = [];
      for (const t of T) { if (t.ci !== ci || dist(t.c, ref) > 45) continue; const P = t.P, th = 34;
        for (let i = t.s1 + 1; i + 2 < P.length; i++) if (P[i] && P[i + 1] && P[i + 2] && dist(P[i], t.c) > th && dist(P[i + 1], t.c) > th && dist(P[i + 2], t.c) > th) {
          // milieu du passage de la bande à ce qui suit
          const c2 = P[Math.min(P.length - 1, i + Math.max(2, Math.round(t.span * 0.012)))] || P[i + 2], half = dist(c2, t.c) / 2; let j = i; while (j > t.s1 && dist(P[j - 1], t.c) >= half) j--;
          ws.push(j - t.k0); break;
        } }
      if (ws.length < 2) return null;
      const tol = Math.max(2, T.find(t => t.ci === ci).span * 0.006); let best = null;
      for (const w of ws) { const g = ws.filter(x => Math.abs(x - w) <= tol); if (!best || g.length > best.length || (g.length === best.length && w > best.w)) best = Object.assign(g, { w }); }
      if (best.length < 2) return null; best.sort((a, b) => a - b); let w = best[best.length >> 1];
      // Un groupe plus large et d'accord lui aussi l'emporte : ce qui trompe une tranche (texte dans la bande, dessin qui
      // déborde) raccourcit la mesure, alors que ce qui l'allonge ne tombe pas deux fois au même endroit
      const besoin = Math.max(2, Math.ceil(ws.length * 0.25));
      for (const x of ws) { if (x <= w + tol) continue; const g = ws.filter(y => Math.abs(y - x) <= tol).sort((a, b) => a - b); if (g.length >= besoin && g[g.length >> 1] > w) w = g[g.length >> 1]; }
      out.push(w);
    }
    return out; // largeurs en px : gauche, droite, haut, bas
  };
  if (type === 'rgb') { const b = ctrCadreRGB(d, W, H, ox, oy); if (b) return b; }
  if (type === 'bande' && !dos) { let b = null; try { b = bandeFine(); } catch (e) { b = null; }
    if (b) return [ox[0], ox[0] + b[0], ox[1] - b[1], ox[1]].map(v => v / W * 100).concat([oy[0], oy[0] + b[2], oy[1] - b[3], oy[1]].map(v => v / H * 100)); }
  // Dos : la photo n'est jamais tout à fait droite, et un trait de cadre un peu penché se noie dans la moyenne de toute la
  // hauteur (Gengar Fossil, photo de 720 px : trait droit posé dans le tourbillon). On cherche le saut dans 6 bandes
  // et on garde la position du milieu (médiane) : une bande trompée par le dessin ne tire plus le trait.
  const bandes = (n, m, idx) => [0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map(a => { const P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let r = 0, gg = 0, bb = 0, k = 0; for (let j = Math.round(m * a); j < m * (a + 0.1); j++) { const o = idx(i, j) * 4; r += d[o]; gg += d[o + 1]; bb += d[o + 2]; k++; } P[i * 3] = r / k; P[i * 3 + 1] = gg / k; P[i * 3 + 2] = bb / k; } return P; });
  const med = l => { l = l.filter(v => v != null).sort((a, b) => a - b); return l.length >= 3 ? l[l.length >> 1] : null; };
  // e-Card : on sait où finit la bordure dorée (gauche ≈ 11 % de la largeur, droite ≈ 3,5 %, haut ≈ 2 à 4 % de la hauteur,
  // bas ≈ 6,5 %, mesurés sur les images officielles). Sans cette fenêtre, le saut le plus franc était le bas de la barre du nom
  // (holo pâle, moins contrasté que le dessin) ou la barre Faiblesse : trait du haut sous le nom (Lugia 30 ans, 21/12/2026).
  const EC = { x: [[0.065, 0.165], [0.015, 0.09]], y: [[0.015, 0.09], [0.03, 0.115]] };
  const pair = (p, P, n, o, B, ec) => {
    const [o1, o2] = o, span = o2 - o1;
    if (ec) { const e1 = holo(P, o1, 1, span, 0.6, ec[0][0], ec[0][1]), e2 = holo(P, o2 - 1, -1, span, 0.6, ec[1][0], ec[1][1]);
      if (e1 != null && e2 != null) return [o1, e1, e2 + 1, o2].map(v => v / n * 100); }
    const i1 = (B ? med(B.map(Q => holo(Q, o1, 1, span, 0.4))) ?? holo(P, o1, 1, span) : nette ? holo(P, o1, 1, span) : inner(P, o1, 1, span)) ?? first(p, o1 + span * 0.02, o1 + span * 0.14, 1);
    const i2 = (B ? med(B.map(Q => holo(Q, o2 - 1, -1, span, 0.4))) ?? holo(P, o2 - 1, -1, span) : nette ? holo(P, o2 - 1, -1, span) : inner(P, o2 - 1, -1, span)) ?? first(p, o2 - span * 0.14, o2 - span * 0.02, -1);
    return [o1, i1, i2 + 1, o2].map(v => v / n * 100);
  };
  const ec = type === 'ecard' && !dos ? EC : null;
  return [...pair(col, colC, W, ox, dos && bandes(W, H, (x, y) => y * W + x), ec && ec.x), ...pair(row, rowC, H, oy, dos && bandes(H, W, (y, x) => y * W + x), ec && ec.y)];
}
// Parts gauche et haut (en %) d'une mesure
const ctrShares = L => { const l = L[1] - L[0], r = L[3] - L[2], t = L[5] - L[4], b = L[7] - L[6]; return l > 0 && r > 0 && t > 0 && b > 0 ? [l / (l + r) * 100, t / (t + b) * 100] : null; };
function ctrResult(L = CTR.L, side = CTR.side) {
  if (!L) return null;
  const sh = ctrShares(L); if (!sh) return { bad: true };
  // Cristal (e-card) : la gauche et le bas sont plus larges par design, le haut et la droite ont la même bordure.
  // On compare donc haut ↔ droite et gauche ↔ bas, en pixels (les deux sens n'ont pas la même échelle en %).
  if (side === 'recto' && CTR.type === 'ecard') {
    const asp = CTR.asp || 0.72, l = (L[1] - L[0]) * asp, r = (L[3] - L[2]) * asp, t = L[5] - L[4], b = L[7] - L[6];
    const lr = Math.round(t / (t + r) * 100), tb = Math.round(l / (l + b) * 100), worst = Math.max(lr, 100 - lr, tb, 100 - tb);
    return { lr, tb, worst, psa: (PSA_CTR.find(([, f]) => worst <= f) || [1])[0], ref: false, ecard: true, labs: ['Haut / Droite', 'Gauche / Bas'] };
  }
  let [lr, tb] = sh.map(Math.round);
  // Comparaison avec l'image officielle : on ne compte que l'écart avec une carte parfaitement centrée
  // Bande plus large en bas par dessin (type « bande ») : la comparaison avec l'image officielle se fait toute seule
  if (side === 'recto' && CTR.type === 'bande' && CTR.key && !(CTR.ref && CTR.ref.key === CTR.key)) ctrRefAuto();
  const ref = side === 'recto' && CTR.ref && CTR.ref.on && CTR.ref.key === CTR.key && CTR.ref.sh;
  if (ref) { lr = Math.round(Math.max(1, Math.min(99, 50 + sh[0] - ref[0]))); tb = Math.round(Math.max(1, Math.min(99, 50 + sh[1] - ref[1]))); }
  const worst = Math.max(lr, 100 - lr, tb, 100 - tb), back = side === 'verso';
  const psa = (PSA_CTR.find(([, f, v]) => worst <= (back ? v : f)) || [1])[0];
  return { lr, tb, worst, psa, ref: !!ref, labs: ['Gauche / Droite', 'Haut / Bas'] };
}
// Image officielle de la carte, mesurée exactement comme une photo redressée (même marge, même méthode)
async function ctrRefMeasure(c) {
  await imagesPretes();
  const order = PKM ? imgOrder(c, prefLang(c)).filter(l => l[0] !== '@') : ['x']; // jamais l'image d'un autre set : ses marges ne sont pas celles de cette carte
  for (const l of order) {
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = imgUrl(c, l, 'high'); });
      const W = img.naturalWidth, H = img.naturalHeight, m = 0.06, cw = Math.round(W * (1 + 2 * m)), ch = Math.round(H + 2 * m * W);
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
      g.fillStyle = '#2a2b2a'; g.fillRect(0, 0, cw, ch); g.drawImage(img, m * W, m * W);
      const im2 = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = cv.toDataURL('image/jpeg', 0.92); });
      const L = ctrDetect(im2, { x: m / (1 + 2 * m) * 100, y: m * W / ch * 100 }), sh = ctrShares(L);
      if (sh) return sh;
    } catch (e) {}
  }
  return null;
}
function ctrRefAuto() {
  const key = CTR.key, c = BYKEY.get(key); if (!c) return; CTR.ref = { key, wait: true };
  ctrRefMeasure(c).then(sh => { if (CTR.key !== key || !CTR.ref || CTR.ref.key !== key || !CTR.ref.wait) return; CTR.ref = sh ? { key, sh, on: true } : { key, err: true }; if (route() === 'centrage' || route() === 'ma-carte' || route() === 'scanner') render(); });
}
function ctrRef() {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || CTR.side !== 'recto' || CTR.type === 'ecard') return '';
  const R = CTR.ref && CTR.ref.key === CTR.key ? CTR.ref : null;
  if (R && R.wait) return `<div class="small" style="text-align:center">${F('Mesure de l’image officielle…')}</div>`;
  if (R && R.on && R.sh) return `<div class="small" style="text-align:center">${F('Comparée à l’image officielle ({0} · {1}) : seul l’écart compte.', Math.round(R.sh[0]) + '/' + Math.round(100 - R.sh[0]), Math.round(R.sh[1]) + '/' + Math.round(100 - R.sh[1]))} <button class="linkbtn" data-act="ctrref" data-v="0">${F('Mesure brute')}</button></div>`;
  if (R && R.err) return `<div class="small" style="text-align:center">${F('Image officielle indisponible pour cette carte.')}</div>`;
  return `<button class="btn small" data-act="ctrref" data-v="1" style="align-self:center">${F('Comparer à l’image officielle')}</button>`;
}
// Navigateur intégré de Facebook, Instagram, Messenger ou TikTok (lien ouvert depuis un post) : l'appareil photo
// et le choix de fichier y sont souvent bloqués. On le dit, avec un bouton pour ouvrir le vrai navigateur sur Android.
function appIntegree() {
  const ua = navigator.userAgent || '';
  return /Instagram/i.test(ua) ? 'Instagram' : /FBAN\/Messenger|MessengerForiOS|Orca-Android/i.test(ua) ? 'Messenger' : /FBAN|FBAV|FB_IAB|FBIOS/.test(ua) ? 'Facebook' : /musical_ly|BytedanceWebview|TikTok/i.test(ua) ? 'TikTok' : '';
}
function ctrNavIntegre() {
  const app0 = appIntegree(); if (!app0) return '';
  const android = /Android/i.test(navigator.userAgent), host = location.host || 'callitcards.com', url = `https://${host}/?ouvrir=centrage`;
  const intent = `intent://${host}/?ouvrir=centrage#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  return `<div class="note">${F('Tu es dans le navigateur de {0} : il bloque souvent l’appareil photo.', app0)} ${android ? `<a class="btn small primary" href="${intent}" style="margin-top:6px">${F('Ouvrir dans le navigateur')}</a>` : F('Touche ••• en haut à droite, puis « Ouvrir dans le navigateur ».')}</div>`;
}
/* On repart de zéro : photos des deux faces, contours, analyse. Pour une autre carte, ou une nouvelle analyse lancée depuis le
   scan : sans ça, le verso d'avant revenait dans la nouvelle analyse (vu le 28/11/2026 sur le Dracaufeu de Blaine).
   redresse.js écoute l'évènement pour oublier aussi ses calages et la sauvegarde sur l'appareil. */
function ctrRepart() {
  CTR._t = 'cls'; CTR.tm = ''; // le type choisi pour la carte d'avant (e-Card…) ne passe pas à la suivante (Jérémie, 4/12/2026)
  CTR.gardeVu = false; CTR.itemId = null; CTR.img = null; CTR.L = null; CTR.sel = 0; CTR.ia = null; CTR.faces = {}; CTR.side = 'recto'; CTR.okd.clear(); CTR.zoom = 1; CTR.sx = CTR.sy = 0;
  document.dispatchEvent(new Event('callit-ctr-repart'));
}
/* La carte est reconnue (ou choisie) après la photo : si son type change (e-Card : gauche et bas plus larges), les traits verts
   du recto sont replacés pour ce type, comme si on l'avait choisi à la main (Jérémie, 4/12/2026 : « ça s'adaptait pas tout le temps »). */
function ctrAdapteType(avant) {
  if (CTR.type === avant) return;
  const redo = (src, L, fin) => { const img = new Image(); img.onload = () => { try { const N = ctrDetect(img, { x: L[0], y: L[4] }); fin(L.map((v, i) => [1, 2, 5, 6].includes(i) || (CTR.type === 'rgb' && !CTR.okd.has(src)) ? N[i] : v)); } catch (e) { /* traits gardés */ } render(); }; img.src = src; }; // Mew RGB : le bord de la carte est repris aussi
  if (CTR.side === 'recto' && CTR.img && CTR.L) redo(CTR.img, CTR.L, L => { CTR.L = L; });
  else { const f = CTR.faces.recto; if (f && f.img && f.L) redo(f.img, f.L, L => { f.L = L; }); }
}
/* « Mesurer le centrage » : la photo d'abord, puis la carte reconnue toute seule (la reconnaissance gratuite du scan) et
   « C'est bien elle ? ». Le type (e-Card…) vient alors de la carte ; il n'est demandé que si la carte n'est pas trouvée
   (Jérémie, 16/12/2026 : « il prend la photo, on la reconnaît, on lui demande si c'est bien elle, et après go »). */
// Photo choisie (16/12/2026, « le mot d'ordre est fluidité ») : l'écran suivant s'affiche tout de suite, avec la photo et un
// trait qui bouge ; le repérage des coins puis la recherche de la carte, qui occupent l'appli près d'une seconde, ne partent
// qu'ensuite. Rien n'est figé à l'œil : ce qui bouge à ce moment-là ne dépend pas de ces calculs.
// « Lecture de la carte… » : un pourcentage et une jauge qui avancent (16/12/2026, Jérémie : la barre qui allait et venait
// ne lui plaisait pas, « un % qui évolue »). Vite jusqu'à 80 %, puis lentement jusqu'à 99 % : la carte arrive en général avant.
// Tout est en transform confié au navigateur : ça continue d'avancer pendant que l'appli cherche la carte, et l'écran
// peut être redessiné sans que le compte reparte de zéro (il reprend à l'instant où il en était).
const ctrChiffres = n => { let h = ''; for (let i = 0; i <= n; i++) h += '<b>' + (n > 9 ? i % 10 : i) + '</b>'; return h; };
const CTR_LECT = { rapide: 1800, total: 9000 };
function ctrLectAnime() {
  const R = CTR.rec, g = document.querySelector('.ctr-qui-grand .ctr-jauge > span'); if (!R || !g || !g.animate || g.dataset.ok) return;
  g.dataset.ok = '1'; if (!R.lectT0) R.lectT0 = performance.now();
  const { rapide, total } = CTR_LECT, quand = n => (n <= 80 ? n / 80 * rapide : rapide + (n - 80) / 19 * (total - rapide)) / total;
  const opt = { duration: total, fill: 'both' }, pas = [], diz = [];
  for (let n = 0; n <= 99; n++) { pas.push({ transform: `translateY(${-n}em)`, offset: quand(n), easing: 'steps(1, end)' }); if (n % 10 === 0) diz.push({ transform: `translateY(${-n / 10}em)`, offset: quand(n), easing: 'steps(1, end)' }); }
  pas.push({ transform: 'translateY(-99em)', offset: 1 }); diz.push({ transform: 'translateY(-9em)', offset: 1 });
  const u = document.querySelector('.ctr-pc .u s'), d = document.querySelector('.ctr-pc .d s');
  const anims = [g.animate([{ transform: 'scaleX(0)', offset: 0 }, { transform: 'scaleX(.8)', offset: rapide / total }, { transform: 'scaleX(.99)', offset: 1 }], opt)];
  if (u) anims.push(u.animate(pas, opt)); if (d) anims.push(d.animate(diz, opt));
  const t = performance.now() - R.lectT0; anims.forEach(a => { a.currentTime = t; });
}
window.ctrLectAnime = ctrLectAnime;
// La même jauge pour toutes les lectures de carte (Scanner, Ma carte, résultat du scan) : 16/12/2026, Jérémie, « animation
// horrible de la recherche de la carte » = l'ancienne barre suivait la lecture, repartait à zéro à « Lecture de plus près »
// et pouvait reculer. Elle avance maintenant à l'heure, depuis le début de cette lecture (scanState.lectT0).
const lectJauge = () => `<div class="ctr-lect-l"><div class="ctr-jauge"><span></span></div><span class="ctr-pc" aria-hidden="true"><i class="d"><s>${ctrChiffres(9)}</s></i><i class="u"><s>${ctrChiffres(99)}</s></i> %</span></div>`;
window.lectJauge = lectJauge;
function lectAnime(g, H) {
  if (!H || !g || !g.animate || g.dataset.ok) return;
  g.dataset.ok = '1'; if (!H.lectT0) H.lectT0 = performance.now();
  const box = g.closest('.ctr-lect-l') || document, { rapide, total } = CTR_LECT, quand = n => (n <= 80 ? n / 80 * rapide : rapide + (n - 80) / 19 * (total - rapide)) / total;
  const opt = { duration: total, fill: 'both' }, pas = [], diz = [];
  for (let n = 0; n <= 99; n++) { pas.push({ transform: `translateY(${-n}em)`, offset: quand(n), easing: 'steps(1, end)' }); if (n % 10 === 0) diz.push({ transform: `translateY(${-n / 10}em)`, offset: quand(n), easing: 'steps(1, end)' }); }
  pas.push({ transform: 'translateY(-99em)', offset: 1 }); diz.push({ transform: 'translateY(-9em)', offset: 1 });
  const u = box.querySelector('.ctr-pc .u s'), d = box.querySelector('.ctr-pc .d s');
  const anims = [g.animate([{ transform: 'scaleX(0)', offset: 0 }, { transform: 'scaleX(.8)', offset: rapide / total }, { transform: 'scaleX(.99)', offset: 1 }], opt)];
  if (u) anims.push(u.animate(pas, opt)); if (d) anims.push(d.animate(diz, opt));
  const t = performance.now() - H.lectT0; anims.forEach(a => { a.currentTime = t; });
}
// Toute jauge de lecture qui apparaît (hors « C'est bien elle ? », animée par ctrLectAnime) part à l'heure de sa lecture
new MutationObserver(() => {
  document.querySelectorAll('.lect-scan .ctr-jauge > span:not([data-ok])').forEach(g => lectAnime(g, scanState));
}).observe(document.documentElement, { childList: true, subtree: true });
function ctrPhoto(file) {
  const tot = ctrReconnaitPrepare(file);
  if (!tot) { ctrLoad(file); return; }
  render(); if (window.CallItRedresse && CallItRedresse.entreQuestion) CallItRedresse.entreQuestion();
  setTimeout(() => { ctrLoad(file); setTimeout(() => ctrReconnait(file, tot), 0); }, 90);
}
// Dit si la carte de cette photo sera cherchée, et prépare l'écran d'attente
function ctrReconnaitPrepare(file) {
  if (CTR.scan || CTR.mode === 'analyser' || CTR.side !== 'recto' || typeof runScan !== 'function') return null;
  if (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] !== 'centrage') return null;
  if (/[?&]carte=/.test(location.hash)) return null; // carte donnée par la fiche (dans l'adresse) : rien à reconnaître
  CTR.key = ''; CTR.ref = null; CTR.recCle = false;
  return CTR.rec = { etat: 'lecture', debut: true, src: URL.createObjectURL(file) };
}
async function ctrReconnait(file, R) {
  if (!R || CTR.rec !== R) return;
  try { await runScan(file, { reste: true }); } catch (e) { /* pas reconnue : on la cherchera par son nom */ }
  if (CTR.rec !== R) return;
  // Carte reconnue pour de bon : plus de « C'est bien elle ? Oui / Non » (17/12/2026, test avec 6 profils) ; « Ce n'est pas elle ? » reste sous son nom
  const st = typeof scanState !== 'undefined' ? scanState : null, x = st && st.sure && st.results && st.results[0];
  if (x && x.key && !CTR.key) { const av = CTR.type; CTR.key = x.key; CTR.ref = null; CTR.recCle = true; CTR.typeVoir = false; ctrAdapteType(av); }
  R.etat = 'fini'; render(); if (!CTR.key) window.scrollTo(0, 0);
}
function ctrQui(avantCalage) {
  const R = CTR.rec; if (!R || R.sans || CTR.key || CTR.side !== 'recto' || (!CTR.img && !avantCalage)) return '';
  const ph = `<img class="mc-art ctr-qui-ph" src="${esc(R.src || ctrSrc(CTR.img))}" alt="">`;
  const st = typeof scanState !== 'undefined' ? scanState : null;
  if (R.etat === 'lecture') return `<div class="panel ctr-qui${avantCalage ? ' ctr-qui-grand' : ''}"><div class="mc-row">${ph}<div class="stack" style="gap:8px;flex:1;min-width:0"><b>${F('Lecture de la carte…')}</b><div class="ctr-lect-l"><div class="ctr-jauge"><span></span></div><span class="ctr-pc" aria-hidden="true"><i class="d"><s>${ctrChiffres(9)}</s></i><i class="u"><s>${ctrChiffres(99)}</s></i> %</span></div></div></div></div>`;
  const res = (st && st.results ? st.results : []).filter(x => x && x.key).slice(0, 7), x = res[0];
  const tuile = y => `<button type="button" class="mc-tile" data-act="ctrqui" data-key="${esc(y.key)}"><span class="mc-art">${cimg(y)}</span><b>${esc(cardName(y))}</b><span class="small">${esc(setName(y.set))} · ${esc(numLabel(y))}</span></button>`;
  if (x && !R.non) return `<div class="panel ctr-qui${avantCalage ? ' ctr-qui-grand' : ''}"><div class="mc-row">${ph}<span class="mc-art">${cimg(x)}</span><div class="stack" style="gap:3px;min-width:0"><b>${esc(cardName(x))}</b><span class="small">${esc(setName(x.set))} · ${esc(numLabel(x))}</span>
    <div class="row ctr-qui-q" style="gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><span>${F('C’est bien elle ?')}</span><button type="button" class="btn small primary" data-act="ctrqui" data-key="${esc(x.key)}">${F('Oui')}</button><button type="button" class="btn small" data-act="ctrquinon">${F('Non')}</button></div></div></div></div>`;
  const autres = res.slice(x && R.non ? 1 : 0, 7);
  return `<div class="panel ctr-qui stack" style="gap:10px"><b>${F(autres.length ? 'Laquelle est-ce ?' : 'Quelle carte ?')}</b>${autres.length ? `<div class="mc-tiles">${autres.map(tuile).join('')}</div>` : ''}
    <input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div>
    <button type="button" class="linkbtn" data-act="ctrquisans" style="align-self:flex-start">${F('Je ne la trouve pas')}</button></div>`;
}
// La question se pose juste après la photo, avant « Caler la carte » (16/12/2026, Jérémie : « pourquoi valider c'est bien elle
// après avoir fait les bords ? ») : redresse.js affiche cet écran à la place du calage tant qu'elle n'a pas de réponse.
window.ctrDemandeEcran = () => { const h = ctrQui(true); return h ? `<div class="top top-start">${backBtn()}<h1 class="title">${F('Mesurer le centrage')}</h1></div><div class="pad stack">${h}</div>` : ''; };
// « La bonne photo » : l'animation ne repart pas du début quand la page est redessinée (16/12/2026, Jérémie : « au début ça
// saute » ; la page est redessinée environ 4 s après l'ouverture). Chaque scène reprend là où elle en était.
let VX_T0 = 0, VX_VU = null;
function vxCale() {
  const el = document.querySelector('.ctr-ex .vx'); if (!el || el === VX_VU || !el.getAnimations) return;
  const now = performance.now(); if (!VX_VU || !VX_T0 || now - VX_T0 > 6e5) VX_T0 = now;
  VX_VU = el; const t = now - VX_T0; if (t > 50) el.getAnimations({ subtree: true }).forEach(a => { try { a.currentTime = t; } catch (e) { /* animation finie */ } });
}
function viewCentrage(params) {
  if (CTR.rec && CTR.rec.debut && !CTR.rec.sans && CTR.mode !== 'analyser') { const q = window.ctrDemandeEcran(); if (q) return q; } // photo choisie : la suite tout de suite
  const key = params.get('carte') || ''; if (key && key !== CTR.key) { if (CTR.key) ctrRepart(); CTR.first = false; CTR.lang = ''; } if (key) CTR.key = key;
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null;
  const res = ctrResult(), okd = CTR.img && CTR.okd.has(CTR.img);
  const lines = CTR.L ? CTR.L.map((v, i) => `<div class="ctr-line ${i < 4 ? 'v' : 'h'} ${i % 4 === 0 || i % 4 === 3 ? 'out' : 'in'}${CTR.sel === i ? ' sel' : ''}" style="${i < 4 ? 'left' : 'top'}:${v}%" data-i="${i}"></div>`).join('') : '';
  if (ctrCourt(res, okd)) return viewCentrageCourt(c, sc, res, okd, lines);
  if (CTR.mode === 'analyser') return viewAnalyser(c, sc, res, okd, lines);
  const avant = !CTR.img && !Object.values(CTR.faces).some(f => f && f.img); // avant la première photo : la photo, rien d'autre
  if (avant) requestAnimationFrame(vxCale);
  const demande = !avant && !c && !sc && CTR.rec && !CTR.rec.sans && CTR.side === 'recto' && !!CTR.img; // « C'est bien elle ? » : seule à l'écran
  return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Mesurer le centrage')}</h1></div>
  <div class="pad stack${demande ? ' ctr-demande' : ''}" style="gap:12px">
    ${c ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${esc(numLabel(c))}${CTR.recCle ? ` · <button type="button" class="linkbtn" data-act="ctrquinon">${F('Ce n’est pas elle ?')}</button>${CTR.typeVoir ? '' : ` · <button type="button" class="linkbtn" data-act="ctrtypevoir">${F('Changer le type')}</button>`}` : ''}</div>${ctrEx(c)}` : sc ? `<div class="small">${esc([sc.name, sc.sub].filter(Boolean).join(' · '))}</div>` : ''}
    ${avant ? '' : `<div class="face" role="group" aria-label="${F('Face de la carte')}" style="align-self:flex-start">${[['recto', 'Recto'], ['verso', 'Verso']].map(([k, l]) => { const done = k === CTR.side ? CTR.L : (CTR.faces[k] || {}).L; return `<button data-act="ctrside" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}${done ? ' ✓' : ''}</button>`; }).join('')}</div>`}
    ${avant ? '' : ctrQui()}
    ${avant || (CTR.rec && !CTR.rec.sans && (!c || !CTR.typeVoir)) ? '' : ctrType()}
    ${CTR.img ? '' : ctrNavIntegre()}
    ${okd && res && !res.bad ? '' : `<div class="row ctr-actions" style="gap:8px;flex-wrap:wrap"><label class="btn small primary">${icon('camera', 16)} ${F('Prendre une photo')}<input type="file" accept="image/*" capture="environment" class="sr" id="ctrfile"></label><label class="btn small">${F('Choisir dans la galerie')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label>
</div>`}
    ${CTR.img ? '' : `<div class="ctr-ex"><div class="ctr-ex-art">${vrDemo('photo', BYKEY.get('en:base1:58') || vrCartes(3)[1])}</div><div class="ctr-ex-tx"><b>${F('La bonne photo')}</b><ul><li>${F('Carte bien à plat, de face')}</li><li>${F('Sur un fond uni, sans reflet')}</li><li>${F('Ensuite : en blanc les bords de la carte, en vert le cadre de l’illustration')}</li></ul><span class="small">${F('La photo reste sur ton appareil.')}</span></div></div>`}
    ${CTR.img ? `${res && !res.bad ? ctrCourbeBloc() : ''}${res && !res.bad && !okd ? `<div class="panel stack ctr-check" style="gap:8px"><b style="font-size:var(--t-m)">${F('Vérifie les contours')}</b>
      <ol class="rd-steps"><li>${F('Les traits blancs suivent les bords de la carte.')}</li><li>${F('Les traits verts suivent le cadre de l’illustration.')}</li><li>${F('Un trait décalé ? Touche-le et fais-le glisser.')}</li></ol>
      <div class="small">${F('Mesure en cours : {0} · {1}', res.lr + '/' + (100 - res.lr), res.tb + '/' + (100 - res.tb))}</div>
      <button class="btn primary" data-act="ctrok" style="align-self:center">${F('Valider les contours')}</button></div>` : res && !res.bad ? `<div class="panel stack" data-reveal="ctr-${CTR.side}" style="gap:6px"><div class="row" style="justify-content:space-around;text-align:center"><div><div class="small">${F(res.labs[0])}</div><b class="num" style="font-size:var(--t-xl)">${ctrCourbeIgn(CTR.img) ? '≈ ' : ''}${res.lr}/${100 - res.lr}</b></div><div><div class="small">${F(res.labs[1])}</div><b class="num" style="font-size:var(--t-xl)">${ctrCourbeIgn(CTR.img) ? '≈ ' : ''}${res.tb}/${100 - res.tb}</b></div></div>
      ${ctrRef()}${ctrVerdict()}${ctrSuite2()}${ctrComment()}<details class="ctr-seuils"><summary>${F('Seuils officiels pour un 10')}</summary><p class="small">${F('Seuils officiels pour un 10 : PSA et CGC 55/45 au recto et 75/25 au verso ; Beckett 50/50 au recto et 55/45 au verso ; TAG 55/45 au recto et 65/35 au verso. Black Label : 10 partout, donc 50/50 au recto. Une photo se mesure à 1 ou 2 points près, et le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</p></details></div>` : res && res.bad ? `<div class="panel small">${F('Les traits se croisent : remets chaque trait blanc à l’extérieur de son trait vert.')}</div>` : ''}
    <div class="ctr-scroll${okd ? ' locked' : ''}" id="ctrscroll"${CTR.ar ? ` style="aspect-ratio:${CTR.ar}"` : ''}><div class="ctr-wrap${ctrCourbeVu() ? ' ctr-courbe-on' : ''}" id="ctrwrap" style="width:${(CTR.zoom || 1) * 100}%"><img src="${ctrSrc(CTR.img)}" alt="" draggable="false">${ctrCourbeTrace()}${lines}</div></div>
    <div class="row" style="gap:8px;align-items:center;justify-content:center"><button class="btn small" data-act="ctrzoom" data-v="-1" aria-label="${F('Dézoomer')}">−</button><span class="small">${F('Zoom')} ×${Math.round((CTR.zoom || 1) * 10) / 10}</span><button class="btn small" data-act="ctrzoom" data-v="1" aria-label="${F('Zoomer')}">+</button></div>
    ${okd && res && !res.bad ? '' : ctrTools(okd)}
    ${res && !res.bad && !okd ? `<button class="btn primary" data-act="ctrok" style="align-self:center">${F('Valider les contours')}</button>` : ''}
    ${okd && res && !res.bad ? `${ctrBascule('analyser')}<details class="ctr-seuils"><summary>${F('Seuils officiels pour un 10')}</summary><p class="small">${F('Seuils officiels pour un 10 : PSA et CGC 55/45 au recto et 75/25 au verso ; Beckett 50/50 au recto et 55/45 au verso ; TAG 55/45 au recto et 65/35 au verso. Black Label : 10 partout, donc 50/50 au recto. Une photo se mesure à 1 ou 2 points près, et le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</p></details>` : ''}` : ''}
  </div>${tabs('')}`;
}
/* Deux parcours (validés par Jérémie le 28/11/2026, maquette apercus/mesurer-ou-analyser) :
   « Mesurer le centrage » (#/centrage, gratuit, sans compte) et « Analyser la carte » (#/analyse : recto, verso, puis la
   fiche d'analyse). CTR.mode est posé à l'arrivée sur l'écran ; un bouton permet de passer de l'un à l'autre. */
/* Après la mesure (29/11/2026, Jérémie : « À grader ? » et « Plutôt analyser » côte à côte n'étaient pas clairs) :
   1. le verso s'il manque (le centrage se note sur les deux faces) ; 2. « Et maintenant ? » avec deux choix expliqués ;
   3. les petites actions (partager, collection, contours) en liens discrets. */
/* « Soumettre aux Graders » (Jérémie, 29/11/2026 : une case à cocher AVANT l'Analyse complète, pas un bouton de plus) :
   cochée, la publication dans Social (vote « À grader ? ») s'ouvre toute prête dès que l'analyse est finie (CallItSalles). */
const CTR_TRIB = '<svg class="ctr-trib-i" viewBox="2 3 126 74" aria-hidden="true"><g fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 46.5c0-7.5 4.6-11.5 10-11.5s10 4 10 11.5" fill="var(--card-bg)"/><circle cx="30" cy="28" r="5.6" fill="var(--card-bg)"/><path d="M37.5 41 42.5 23"/><rect x="36.5" y="7.5" width="15" height="15.5" rx="2.4" fill="var(--gain)" stroke="var(--gain)" transform="rotate(8 44 15.2)"/><path d="M40.6 15.6l2.6 2.6 4.6-5.4" stroke="#fff" stroke-width="1.9" transform="rotate(8 44 15.2)"/><path d="M90 46.5c0-7.5 4.6-11.5 10-11.5s10 4 10 11.5" fill="var(--card-bg)"/><circle cx="100" cy="28" r="5.6" fill="var(--card-bg)"/><path d="M92.5 41 87.5 24.5"/><rect x="78.5" y="9.5" width="15" height="15.5" rx="2.4" fill="var(--card-bg)" transform="rotate(-8 86 17.2)"/><path d="M83.6 14.8l4.8 4.8M88.4 14.8l-4.8 4.8" transform="rotate(-8 86 17.2)"/><path d="M51 46.5c0-9.4 5.8-14.6 14-14.6s14 5.2 14 14.6" fill="#1d1d22"/><path d="M58.2 33.4 65 43.2l6.8-9.8" fill="var(--card-bg)"/><path d="M63.4 38.6v5.6h3.2v-5.6" fill="#fff" stroke-width="1.1"/><path d="M56.4 39.5v6.4M73.6 39.5v6.4" stroke="#fff" stroke-width="1" opacity=".55"/><circle cx="65" cy="22.5" r="6.4" fill="var(--card-bg)"/><path d="M58.6 21.1c1.6-5.8 11.2-5.8 12.8 0"/><path d="M6 46.5h118" stroke-width="2"/><path d="M9 46.5v25c0 1.6 1.3 2.9 2.9 2.9h106.2c1.6 0 2.9-1.3 2.9-2.9v-25" fill="var(--soft)"/><path d="M16 52.5h26v17H16zM52 52.5h26v17H52zM88 52.5h26v17H88z" stroke-width="1.1" opacity=".55"/><text x="29" y="65.4" text-anchor="middle" fill="var(--gain)" stroke="none" font-family="Geist,system-ui,sans-serif" font-weight="700" font-size="12" letter-spacing="-.4">10</text><text x="101" y="65.4" text-anchor="middle" fill="var(--ink)" stroke="none" font-family="Geist,system-ui,sans-serif" font-weight="700" font-size="12">8</text><g stroke-width="1.2" transform="translate(13 2)"><path d="M52 53.6v11.2M48.2 65.2h7.6"/><path d="M45.6 55.2h12.8"/><circle cx="52" cy="53.4" r="1" fill="var(--ink)"/><path d="M45.6 55.2l-2.1 5.2M45.6 55.2l2.1 5.2M58.4 55.2l-2.1 5.2M58.4 55.2l2.1 5.2"/><path d="M43.2 60.4h4.8a2.4 2.2 0 0 1-4.8 0zM56 60.4h4.8a2.4 2.2 0 0 1-4.8 0z" fill="var(--gain)" stroke="var(--gain)"/></g></g></svg>';
// Le jury est coché d'avance pour un membre (Jérémie, 07/12/2026) ; décoché une fois, il le reste. Sans compte, il est
// proposé décoché : c'est en le cochant qu'on ouvre « Rejoins les Graders ».
const juryCoche = () => S.soumettre === true || (S.soumettre !== false && !!(me || sessionGardee()));
function ctrCaseGraders() {
  if (!window.CallItSalles) return '';
  // Le petit tribunal des Graders (Jérémie, 04/12/2026 : « s'en remettre aux Graders », un tribunal qui fait penser au vote)
  return `<label class="ctr-graders ctr-trib">${CTR_TRIB}<span><b>${F('Le jury des Graders')}</b><span class="small">${F('Les membres votent : à grader ou pas ?')}</span></span><input type="checkbox" class="ctr-sw" role="switch" data-act="ctrgraders"${juryCoche() ? ' checked' : ''}></label>`;
}
// Fin de l'analyse. La fenêtre de publication ne s'ouvre d'elle-même que si la personne l'a demandé : jury coché de sa main,
// ou bouton « analyse offerte » de la publication. Jury seulement coché d'avance (Jérémie, 07/12/2026 : « c'est quoi cette page
// qui se met toute seule ? ») : un petit message avec « Publier », qui disparaît seul.
function ctrSoumettreApres() {
  if (!window.CallItSalles || CTR.soumis === CTR.img) return;
  const demande = S.soumettre === true || CTR.socialOffert;
  if (!demande && !juryCoche()) return;
  CTR.soumis = CTR.img; CTR.socialOffert = false;
  if (demande) setTimeout(() => CallItSalles.depuisAnalyse(), 700);
  else setTimeout(() => toastAction(F('Montrer cette analyse aux Graders ?'), F('Publier'), () => CallItSalles.depuisAnalyse(), 9000), 700);
}
// Comment le centrage est calculé (Jérémie, 30/11/2026 : l'expliquer, et le cas des e-Card / cristal quand c'en est une)
function ctrComment() {
  const ec = CTR.type === 'ecard';
  return `<details class="ctr-seuils ctr-comment"${ec ? ' open' : ''}><summary>${F('Comment le centrage est calculé')}</summary><p class="small">${F('On mesure la bordure de chaque côté, entre le bord de la carte (trait blanc) et le cadre de l’illustration (trait vert). Puis on compare gauche et droite, haut et bas : 50/50, c’est parfaitement centré ; 60/40, un côté a une bordure plus large.')}</p>${ec ? `<p class="small"><b>${F('e-Card / cristal')}</b> · ${F('Sur ces cartes, le cadre est décalé exprès : on compare le haut à la droite et la gauche au bas, comme les sociétés de gradation.')}</p>` : ''}</details>`;
}
// Fin de l'écran du centrage dans le parcours du Scanner (Jérémie, 30/11/2026) : partager le centrage, ou lancer l'analyse
function ctrSuiteScan(other, manque) {
  const sc = window.CallItScanner, ok = sc && sc.iaOk && sc.iaOk();
  const etape = manque ? `<div class="ctr-etape"><div><b>${F(other === 'verso' ? 'Mesure aussi le verso' : 'Mesure aussi le recto')}</b><span class="small">${F('Les sociétés notent le centrage sur les deux faces.')}</span></div><button class="btn small primary" data-act="ctrside" data-v="${other}">${F(other === 'verso' ? 'Mesurer le verso' : 'Mesurer le recto')}</button></div>` : '';
  const ana = ok ? `<button class="btn primary" data-act="ctrscanana">✦ ${F('Lancer l’analyse')}</button>` : `<button class="btn primary" data-act="ctrcompte">✦ ${F('Lancer l’analyse')}</button>`;
  return `${etape}<div class="ctr-suite"><div class="ctr-suite-t">${F('Et maintenant ?')}</div>
    <div class="ctr-fin"><div class="ctr-fin-l"><button class="btn" data-act="ctrshare">${icon('share', 16)} ${F('Partager mon centrage')}</button><span class="small">${F('Une image avec tes mesures, prête à envoyer.')}</span></div>
    <div class="ctr-fin-l">${ana}<span class="small">${F(ok || membre() ? 'Coins, bords, surface et note, puis une page à partager.' : 'Coins, bords, surface et note · compte gratuit.')}</span></div></div>${ctrCaseGraders()}</div>
  <div class="row ctr-res-liens"><button class="linkbtn" data-act="ctredit">${F('Ajuster le centrage')}</button></div>`;
}
function ctrSuite2() {
  const other = CTR.side === 'recto' ? 'verso' : 'recto', o = CTR.faces[other], ro = o && o.L && CTR.okd.has(o.img) && ctrResult(o.L, other);
  const k = CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '';
  // Parcours du Scanner : l'autre face seulement si sa photo a été prise
  if (CTR.scan) return ctrSuiteScan(other, !!(o && o.img) && (!ro || ro.bad));
  const manque = !ro || ro.bad;
  const etape = manque ? `<div class="ctr-etape"><div><b>${F(other === 'verso' ? 'Mesure aussi le verso' : 'Mesure aussi le recto')}</b><span class="small">${F('Les sociétés notent le centrage sur les deux faces.')}</span></div><button class="btn small primary" data-act="ctrside" data-v="${other}">${F(other === 'verso' ? 'Mesurer le verso' : 'Mesurer le recto')}</button></div>` : '';
  const choix = [
    ['#/a-grader', 'À grader ?', 'Note possible, cote de la carte et prix d’une gradation.', 'grade'],
    ['#/analyse' + k, 'Analyse complète', 'Coins, bords, surface et note estimée.', 'spark'],
  ].map(([h, t, d]) => `<a class="ctr-choix" href="${h}"><b>${F(t)}</b><span class="small">${F(d)}</span><span class="ctr-choix-go" aria-hidden="true">›</span></a>`).join('');
  return `${etape}<div class="ctr-suite"><div class="ctr-suite-t">${F('Et maintenant ?')}</div><div class="ctr-choix-g${manque ? ' apres' : ''}">${choix}</div>${ctrCaseGraders()}</div>
  <div class="row ctr-res-liens"><button class="btn small" data-act="ctrshare">${icon('share', 16)} ${F('Partager ma mesure')}</button>${CTR.key && BYKEY.get(CTR.key) ? `<button class="btn small" data-act="ctradd">${F('Ajouter à ma collection')}</button>` : ''}<button class="linkbtn" data-act="ctredit">${F('Modifier les contours')}</button></div>`;
}
function ctrBascule(vers) {
  const k = CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '';
  return vers === 'analyser'
    ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><a class="btn small" href="#/analyse${k}" style="flex:none">✦ ${F('Plutôt analyser toute la carte ?')}</a><span class="small" style="flex:1;min-width:140px">${F('Coins, bords, surface et note estimée.')}</span></div>`
    : `<div class="stack" style="gap:6px;align-items:flex-start"><a class="btn small" href="#/centrage${k}" style="flex:none">${icon('ruler', 16)} ${F('Plutôt juste mesurer le centrage ?')}</a><span class="small">${F('Gratuit, sans compte.')}</span></div>`;
}
const ctrFaceOk = k => { const img = k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img; return !!(img && CTR.okd.has(img)); };
// Changer de face comme si on touchait Recto / Verso (redresse.js écoute ce même bouton pour la photo à caler)
// Sans bouton Recto / Verso à l'écran, on en pose un, caché, le temps du clic : avant, le changement de face était
// sauté et l'analyse repartait sur la mauvaise face (verso retouché, 29/11/2026).
function ctrFace(v) {
  if (v === CTR.side) return;
  // Toujours un bouton à soi (20/12/2026) : celui trouvé dans la page pouvait être celui du résultat d'une analyse, dont le
  // clic ne changeait pas de face (verso ajouté après l'analyse du recto : ses traits n'étaient jamais montrés)
  const b = document.createElement('button'); b.dataset.act = 'ctrside'; b.dataset.v = v; b.hidden = true; app.appendChild(b);
  b.click(); b.remove();
}
// Après « Valider les contours » dans « Analyser la carte » : le verso s'il manque, sinon l'analyse (recto devant)
function ctrSuite() {
  if (CTR.side === 'recto' && !ctrFaceOk('verso')) { ctrFace('verso'); return; }
  if (CTR.side === 'verso' && ctrFaceOk('recto')) ctrFace('recto');
  ctrIaRun();
}
function viewAnalyser(c, sc, res, okd, lines) {
  const iaOk = window.CallItIA && CallItIA.ready(), compte = !me && !sessionGardee();
  const r = CTR.ia && CTR.ia.img === CTR.img ? CTR.ia : null, ro = ctrFaceOk('recto'), vo = ctrFaceOk('verso');
  const step = (n, lab, on, done) => `<span class="rd-dot${on || done ? ' on' : ''}">${done ? '✓' : n}</span>${on ? `<b>${F(lab)}</b>` : `<span>${F(lab)}</span>`}`;
  const etapes = `<div class="rd-step">${step(1, 'Recto', CTR.side === 'recto' && !(ro && vo), ro)}<span class="rd-sep"></span>${step(2, 'Verso', CTR.side === 'verso', vo)}<span class="rd-sep"></span>${step(3, 'Résultat', !!(r && (r.wait || r.err)), false)}</div>`;
  const v = CTR.side === 'verso';
  const photoBtns = `<div class="row" style="gap:8px;flex-wrap:wrap"><label class="btn small primary">${icon('camera', 16)} ${F(v ? 'Photo du verso' : 'Photo du recto')}<input type="file" accept="image/*" capture="environment" class="sr" id="ctrfile"></label><label class="btn small">${F('Choisir dans la galerie')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label></div>`;
  let corps;
  if (!iaOk) corps = compte ? `<div class="stack" style="gap:6px;align-items:flex-start"><div class="row" style="gap:10px 18px;flex-wrap:wrap"><button class="btn primary" data-act="ctrcompte" data-cm="creer" style="flex:none">${F('Créer mon compte gratuit')}</button><button class="linkbtn" data-act="ctrcompte" data-cm="connecter" style="flex:none">${F('Me connecter')}</button></div><span class="small">${F('L’analyse complète (coins, bords, surface) est réservée aux comptes. Le compte est gratuit.')}</span></div>`
    : `<div class="note">${esc((window.CallItCredits && CallItCredits.raison()) || tr('L’analyse complète n’est pas disponible pour le moment.'))}</div>`;
  else if (!CTR.img) corps = `${ctrType()}${ctrNavIntegre()}${photoBtns}<div class="note">${F(v ? 'Recto calé. Retourne la carte et prends le dos de la même façon.' : 'Une photo nette, de face, avec de la lumière. Après le recto, on te demande le verso.')}</div>${v && ro ? `<button class="linkbtn" data-act="ctrgo" style="align-self:flex-start">${F('Analyser sans le verso')}</button>` : ''}`;
  else if (res && !res.bad && !okd) corps = `<div class="panel stack ctr-check" style="gap:8px"><b style="font-size:var(--t-m)">${F('Vérifie les contours')}</b>
      <ol class="rd-steps"><li>${F('Les traits blancs suivent les bords de la carte.')}</li><li>${F('Les traits verts suivent le cadre de l’illustration.')}</li><li>${F('Un trait décalé ? Touche-le et fais-le glisser.')}</li></ol>
      <button class="btn primary" data-act="ctrok" style="align-self:center">${F('Valider les contours')}</button></div>`;
  else if (okd && !r && !(ro && vo)) corps = `<div class="row" style="gap:8px;flex-wrap:wrap;justify-content:center"><button class="btn primary" data-act="ctrside" data-v="${v ? 'recto' : 'verso'}">${F(v ? 'Photo du recto' : 'Ajouter le verso')}</button><button class="btn" data-act="ctria">✦ ${F('Analyser maintenant')}</button></div>`;
  else corps = ctrIa() || (res && res.bad ? `<div class="note">${F('Reprends la photo : la carte n’est pas assez visible.')}</div>${photoBtns}` : '');
  const photo = CTR.img ? `<div class="ctr-scroll${okd ? ' locked' : ''}" id="ctrscroll"${CTR.ar ? ` style="aspect-ratio:${CTR.ar}"` : ''}><div class="ctr-wrap${ctrCourbeVu() ? ' ctr-courbe-on' : ''}" id="ctrwrap" style="width:${(CTR.zoom || 1) * 100}%"><img src="${ctrSrc(CTR.img)}" alt="" draggable="false">${lines}</div></div>
    ${okd ? '' : `${ctrTools(okd)}<button class="btn primary" data-act="ctrok" style="align-self:center">${F('Valider les contours')}</button>`}` : '';
  return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Analyser la carte')}</h1></div>
  <div class="pad stack" style="gap:12px">
    ${c ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${esc(numLabel(c))}</div>${ctrEx(c)}` : sc ? `<div class="small">${esc([sc.name, sc.sub].filter(Boolean).join(' · '))}</div>` : ''}
    ${etapes}
    ${CTR.img && !r && res && !res.bad ? ctrCourbeBloc() : ''}
    <div class="face" role="group" aria-label="${F('Face de la carte')}" style="display:none">${[['recto', 'Recto'], ['verso', 'Verso']].map(([k, l]) => `<button data-act="ctrside" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}</button>`).join('')}</div>
    ${corps}
    ${photo}
    ${r ? '' : ctrBascule('mesurer')}
  </div>${tabs('')}`;
}
// Bords et surface par l'IA (test : visible seulement quand l'IA est activée sur l'appareil)
// Questions à l'IA sur la carte mesurée (abonnement plus tard ; aujourd'hui clé de test)
function ctrAsk() {
  if (!window.CallItIA || !CallItIA.ready() || !CTR.img) return '';
  const chat = CTR.chat && CTR.chat.img === CTR.img ? CTR.chat.msgs : [];
  return `<div class="stack small ctr-ask" style="gap:8px;border-top:1px solid var(--line);padding-top:10px"><b style="font-size:var(--t-m)">✦ ${F('Une question sur ta carte ?')}</b>
  ${chat.map(m => `<div class="ctr-q">${esc(m.q)}</div><div class="ctr-a">${m.a ? esc(m.a) : m.err ? esc(m.err) : F('Réponse en cours…')}</div>`).join('')}
  ${chat.length ? '' : `<div class="chips wrap">${['Tu vois des défauts ?', 'Elle peut avoir 10 ?', 'Ça vaut le coup de la grader ?'].map(q => `<button class="chip" data-act="ctrask" data-q="${esc(F(q))}">${F(q)}</button>`).join('')}</div>`}
  <form class="row" style="gap:6px" data-form="ctrask" autocomplete="off"><input class="fld" id="ctrq" placeholder="${F('Ex. le coin en bas à droite est abîmé ?')}" maxlength="300" style="flex:1"><button class="btn small primary" type="submit">${F('Demander')}</button></form></div>`;
}
function ctrAskSend(q) {
  q = (q || '').trim(); if (!q || !window.CallItIA) return;
  const img = CTR.img; if (!CTR.chat || CTR.chat.img !== img) CTR.chat = { img, msgs: [] };
  const m = { q }; CTR.chat.msgs.push(m); render();
  const sent = CTR.chat.msgs.filter(x => x.a || x === m);
  // L'autre face (si elle a sa photo) part aussi, et le contexte (mesures, résultat de l'Analyse complète) va dans la
  // consigne, pas dans la question : la réponse ne doit ni contredire la note affichée, ni croire que la personne l'a écrit.
  const other = CTR.side === 'recto' ? 'verso' : 'recto', of = CTR.faces[other] || {};
  CallItIA.question(img, sent, ctrAskContexte(), of.img && of.img !== img ? of.img : null).then(r => { if (r.err) m.err = r.err; else m.a = r.a; if (CTR.img === img) render(); });
}
// Ce que l'écran montre déjà : face affichée, centrage des deux faces, et le résultat de l'Analyse complète s'il existe
function ctrAskContexte() {
  const L = [`Face de la carte sur la première photo : ${CTR.side}.`];
  ['recto', 'verso'].forEach(k => { const r = agFace(k); if (r) L.push(`Centrage mesuré au ${k} : gauche/droite ${r.lr}/${100 - r.lr}, haut/bas ${r.tb}/${100 - r.tb}.`); });
  const fx = ctrIaFaces();
  if (fx.length) {
    const N = ctrNote();
    L.push(`Analyse complète déjà affichée : note maximale espérée PSA ${N.hi}${N.lo < N.hi ? `, plutôt ${N.lo} à ${N.hi}` : ''}${N.cond ? `, état ${N.cond}` : ''}.`);
    N.rows.forEach(r => { if (r[2]) L.push(`${r[1]} : ${r[2]}/5, ${r[3]}${r[4] ? ` (${r[4]})` : ''}.`); });
    fx.forEach(({ j, face }) => { const d = (j.defauts || []).filter(Boolean); if (d.length) L.push(`Points relevés au ${face} : ${d.join(' ; ')}.`); });
  } else L.push('L’Analyse complète (coins, bords, surface) n’a pas encore été faite.');
  return L.join('\n');
}
// Analyse complète : la face affichée, et l'autre face en même temps si elle a sa photo (recto + verso = une seule
// analyse, un seul quota). Pendant l'attente, l'écran de la table lumineuse (attente-analyse.js).
/* o (facultatif, « Scanner une carte ») : o.gros = { recto: [photos], verso: [photos] }, les détails pris de près, lus avec
   leur face ; o.lum, pareil, les photos sous la lampe (2 au plus par face, recalées par lumiere.js) ; o.fin(job, réponse)
   après la lecture de chaque face. */
async function ctrIaRun(o) {
  const gros = f => (o && o.gros && o.gros[f]) || [], lum = f => (o && o.lum && o.lum[f]) || [];
  const plus = f => { const x = {}; if (gros(f).length) x.gros = gros(f); if (lum(f).length) x.lum = lum(f); return Object.keys(x).length ? x : undefined; };
  if (!window.CallItIA || !CTR.img) return;
  const side = CTR.side, other = side === 'recto' ? 'verso' : 'recto', of = CTR.faces[other], oimg = of && of.img;
  const jobs = [{ f: side, img: CTR.img, L: CTR.L }];
  // L'autre face est relue si elle n'a pas encore de réponse, ou si ses contours ont changé depuis (« Modifier les contours »
  // du verso, puis Valider : avant, seul le recto repartait et le verso gardait l'analyse faite avec ses anciens traits, 29/11/2026)
  const prev = (CTR.iaAll || {})[oimg] || {}, memeL = (a, b) => !!(a && b) && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.05);
  if (oimg && oimg !== CTR.img && !(prev.j && (!prev.L || memeL(prev.L, of.L)))) jobs.push({ f: other, img: oimg, L: of.L });
  const put = (img, v) => { if (CTR.img === img) CTR.ia = v; else for (const k of ['recto', 'verso']) if (CTR.faces[k] && CTR.faces[k].img === img) CTR.faces[k].ia = v; };
  const garde = (j, r) => { (CTR.iaAll = CTR.iaAll || {})[j.img] = { img: j.img, ...r, L: j.L && j.L.slice(), ...(lum(j.f).length ? { lampe: 1 } : {}) }; put(j.img, { img: j.img, ...r }); };
  put(CTR.img, { img: CTR.img, wait: true }); render();
  // Même photo, mêmes contours, même mode qu'une analyse déjà faite sur cet appareil : sa réponse revient telle quelle, sans
  // relancer l'IA ni compter une analyse (CallItIA.dejaLu, live.js). Avant, la même photo du Poussifeu donnait 8 au mieux,
  // puis 9 au mieux (28/11/2026). Pour aller plus loin, on ajoute des photos (analyse poussée) ou on change de photo.
  const deja = await Promise.all(jobs.map(j => CallItIA.dejaLu && !plus(j.f) ? CallItIA.dejaLu(j.img, j.f, j.L, finitionIA(CTR.key && BYKEY.get(CTR.key), j.f)) : null));
  jobs.forEach((j, i) => { if (deja[i]) garde(j, deja[i]); });
  const todo = jobs.filter((j, i) => !deja[i]);
  if (!todo.length) { render(); toast(F('Photo déjà analysée : même résultat qu’avant')); ctrSoumettreApres(); return; }
  if (window.CallItAttente) CallItAttente.ouvrir({ devant: side, faces: Object.fromEntries([[side, { img: CTR.img, L: CTR.L }], ...(oimg && oimg !== CTR.img ? [[other, { img: oimg, L: of.L }]] : [])]) });
  // L'autre face déjà analysée (ou retrouvée telle quelle) : sa réponse compte tout de suite pour l'écran d'attente
  if (window.CallItAttente) jobs.concat(oimg && oimg !== CTR.img && jobs.length === 1 ? [{ img: oimg }] : []).filter(j => !todo.includes(j)).forEach(j => CallItAttente.fin(j.img, (CTR.iaAll || {})[j.img]));
  // Crédits (credits.js, 29/11/2026) : l'analyse est payée d'avance (Rapide 10, Précise 80, +10 par photo en plus), une seule
  // fois pour recto + verso ; le ticket reçu accompagne ses appels au relais. Avec la clé de l'appareil, rien n'est compté.
  const photos = new Set(todo.flatMap(j => [...gros(j.f), ...lum(j.f)].map(x => x && typeof x === 'object' ? x.url : x))).size; // un détail envoyé avec les deux faces ne compte qu'une fois
  // Analyse offerte pour une publication dès que le jury est coché, même coché d'avance (Jérémie, 07/12/2026 : « on peut offrir
  // au début, ça permet de faire du contenu »). Le serveur garde la limite de 3 par jour et par membre.
  const quota = window.CallItCredits ? CallItCredits.analyse({ mode: CallItIA.mode ? CallItIA.mode() : 'rapide', photos, faces: todo.length, social: !!(o && o.social) || juryCoche() }).catch(() => ({ ok: false, raison: 'reseau' })) : Promise.resolve({ ok: true });
  quota.then(async q => {
    if (window.CallItAttente && CallItAttente.parti) await CallItAttente.parti(); // les photos se préparent une fois la carte posée (23/12/2026)
    if (q && q.ok === false) {
      CTR.socialOffert = false; if (todo.includes(jobs[0])) put(CTR.img, null); if (window.CallItAttente) CallItAttente.fermer(); render();
      if (q.raison === 'connexion') { save('retourConnexion', '#/centrage'); acctVoir = true; toast(F('Connecte-toi pour l’analyse complète : le compte est gratuit.')); location.hash = '#/reglages'; } else toast(CallItCredits.refus(q));
      return;
    }
    let restent = todo.length, reussie = false;
    todo.forEach(j => CallItIA.bords(j.img, j.f, j.L, Object.assign({ carte: finitionIA(CTR.key && BYKEY.get(CTR.key), j.f), ref: refIA(CTR.key && BYKEY.get(CTR.key), j.f) }, plus(j.f))).then(r => { garde(j, r); if (r && r.j && !r.err) reussie = true; if (o && o.fin) o.fin(j, r); if (window.CallItAttente) CallItAttente.fin(j.img, r); if (window.CallItAttente && CallItAttente.apres) CallItAttente.apres(render); else render(); })
      .finally(() => { if (--restent === 0) { if (CallItIA.ticket) CallItIA.ticket(null); if (reussie) { ctrGarde(); if (window.CallItDepart) CallItDepart.marque('mesure'); } ctrSoumettreApres(); if (window.CallItEtape) CallItEtape(reussie ? 'parcours/5-analyse-finie' : 'parcours/5-analyse-echec'); } }));
  });
}
// Sans compte, le bouton de l'analyse complète n'existe pas : on dit pourquoi et on propose le compte gratuit
const sessionGardee = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; } };
const membre = () => !!(me || sessionGardee()); // déjà connecté, ou session gardée qui se rouvre
/* Page Centrage une fois l'Analyse complète affichée (validée par Jérémie le 28/11/2026, maquette apercus/resultat-court) :
   Recto/Verso, le bloc Analyse complète tel quel, puis tout le reste replié sur 4 lignes. */
// Garde ouvertes les lignes repliées que la personne a ouvertes (la page est redessinée à chaque changement)
document.addEventListener('toggle', e => { const d = e.target; if (!d.matches || !d.matches('details.ctr-pli')) return; CTR.plis = CTR.plis || new Set(); if (d.open) CTR.plis.add(d.dataset.pli); else CTR.plis.delete(d.dataset.pli); }, true);
/* Ouverture douce des lignes repliées (Jérémie, 16/12/2026 : « l'ouverture est brusque » sur « Où faire grader ») :
   la hauteur s'ouvre ou se referme en continu, le contenu glisse un peu en apparaissant. Tout en Web Animations, pour que
   ça marche aussi là où ::details-content n'existe pas (exclu dans ecrans-relief.css pour .ctr-pli). */
document.addEventListener('click', e => {
  const sm = e.target.closest && e.target.closest('details.ctr-pli > summary'); if (!sm) return;
  const d = sm.parentElement, inn = d.querySelector('.ctr-pli-in');
  if (!inn || !inn.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  e.preventDefault(); if (d._anim) return;
  const ouvre = !d.open, EZ = 'cubic-bezier(.22,.8,.24,1)';
  if (ouvre) d.open = true;
  const h = inn.offsetHeight, pb = getComputedStyle(inn).paddingBottom; inn.style.overflow = 'hidden';
  const k = ouvre ? [{ height: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(-8px)' }, { height: h + 'px', paddingBottom: pb, opacity: 1, transform: 'none' }]
    : [{ height: h + 'px', paddingBottom: pb, opacity: 1, transform: 'none' }, { height: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateY(-8px)' }];
  d.classList.toggle('pli-ferme', !ouvre);
  d._anim = inn.animate(k, { duration: ouvre ? 380 : 280, easing: EZ });
  d._anim.onfinish = d._anim.oncancel = () => { d._anim = null; inn.style.overflow = ''; if (!ouvre) { d.open = false; d.classList.remove('pli-ferme'); } };
});
function ctrCourt(res, okd) {
  const r = CTR.ia && CTR.ia.img === CTR.img ? CTR.ia : null;
  return !!(okd && res && !res.bad && r && r.j && r.j.visible !== false && !r.wait && !r.err && window.CallItIA && CallItIA.ready());
}
function ctrPli(k, titre, hint, corps) {
  const open = CTR.plis && CTR.plis.has(k);
  return `<details class="ctr-pli" data-pli="${k}"${open ? ' open' : ''}><summary><span>${titre}</span><span class="ctr-pli-hint">${hint || ''}<b aria-hidden="true">›</b></span></summary><div class="ctr-pli-in stack">${corps}</div></details>`;
}
function viewCentrageCourt(c, sc, res, okd, lines) {
  window.CTR_COURT = true; const ia = ctrIa(); window.CTR_COURT = false;
  // Recto / Verso aussi dans le bloc Centrage (01/12/2026, Jérémie : après l'analyse, il ne trouvait pas comment retoucher
  // le centrage du verso ; le choix de la face n'était qu'en haut de la page)
  const faces = CTR.faces && CTR.faces[CTR.side === 'recto' ? 'verso' : 'recto'] && CTR.faces[CTR.side === 'recto' ? 'verso' : 'recto'].img
    ? `<div class="face" role="group" aria-label="${F('Face de la carte')}" style="align-self:center">${[['recto', 'Recto'], ['verso', 'Verso']].map(([k, l]) => `<button data-act="ctrside" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}</button>`).join('')}</div>` : '';
  const mes = faces + `<div class="row" style="justify-content:space-around;text-align:center"><div><div class="small">${F(res.labs[0])}</div><b class="num" style="font-size:var(--t-xl)">${res.lr}/${100 - res.lr}</b></div><div><div class="small">${F(res.labs[1])}</div><b class="num" style="font-size:var(--t-xl)">${res.tb}/${100 - res.tb}</b></div></div>
      ${ctrRef()}${ctrVerdict()}${ctrBoth()}<div class="row" style="justify-content:center;flex-wrap:wrap"><button class="btn" data-act="ctrshare">${icon('share', 16)} ${F('Partager ma mesure')}</button>${CTR.key && BYKEY.get(CTR.key) ? `<button class="btn" data-act="ctradd">${F('Ajouter à ma collection')}</button>` : ''}</div><div class="small">${F('Seuils officiels pour un 10 : PSA et CGC 55/45 au recto et 75/25 au verso ; Beckett 50/50 au recto et 55/45 au verso ; TAG 55/45 au recto et 65/35 au verso. Black Label : 10 partout, donc 50/50 au recto. Une photo se mesure à 1 ou 2 points près, et le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</div>`;
  const photo = `<div class="ctr-scroll${okd ? ' locked' : ''}" id="ctrscroll"${CTR.ar ? ` style="aspect-ratio:${CTR.ar}"` : ''}><div class="ctr-wrap${ctrCourbeVu() ? ' ctr-courbe-on' : ''}" id="ctrwrap" style="width:${(CTR.zoom || 1) * 100}%"><img src="${ctrSrc(CTR.img)}" alt="" draggable="false">${lines}</div></div>
    <div class="row" style="gap:8px;align-items:center;justify-content:center"><button class="btn small" data-act="ctrzoom" data-v="-1" aria-label="${F('Dézoomer')}">−</button><span class="small">${F('Zoom')} ×${Math.round((CTR.zoom || 1) * 10) / 10}</span><button class="btn small" data-act="ctrzoom" data-v="1" aria-label="${F('Zoomer')}">+</button></div>
    ${ctrTools(okd)}<button class="linkbtn" data-act="ctredit" style="align-self:center">${F('Ajuster le centrage')}</button>`;
  const autre = `${ctrType()}<div class="row" style="gap:8px;flex-wrap:wrap"><label class="btn small primary">${icon('camera', 16)} ${F('Prendre une photo')}<input type="file" accept="image/*" capture="environment" class="sr" id="ctrfile"></label><label class="btn small">${F('Choisir dans la galerie')}<input type="file" accept="image/*" class="sr" id="ctrfile2"></label></div>`;
  return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Analyser la carte')}</h1></div>
  <div class="pad stack" style="gap:12px">
    ${c ? `<div class="small">${esc(cardName(c))} · ${esc(setName(c.set))} · ${esc(numLabel(c))}</div>` : sc ? `<div class="small">${esc([sc.name, sc.sub].filter(Boolean).join(' · '))}</div>` : ''}
    <div class="face" role="group" aria-label="${F('Face de la carte')}" style="align-self:flex-start">${[['recto', 'Recto'], ['verso', 'Verso']].map(([k, l]) => { const done = k === CTR.side ? CTR.L : (CTR.faces[k] || {}).L; return `<button data-act="ctrside" data-v="${k}" aria-pressed="${CTR.side === k}">${F(l)}${done ? ' ✓' : ''}</button>`; }).join('')}</div>
    ${ia}
    <div class="stack" style="gap:8px">
      ${/* Un seul « Centrage » : les chiffres, puis la photo avec ses traits à ajuster (Jérémie, 30/11/2026 : « Contours » et
         « Détail du centrage » étaient deux noms pour la même chose, et il voulait rouvrir le centrage après l'analyse) */ ''}
      ${ctrPli('centrage', F('Centrage'), `${res.lr}/${100 - res.lr} · ${res.tb}/${100 - res.tb}`, mes + photo)}
      ${ctrPli('question', F('Poser une question sur ta carte'), '', ctrAsk())}
      ${ctrPli('autre', F('Autre photo'), '', autre)}
    </div>
  </div>${tabs('')}`;
}
function ctrIa() {
  if (CTR.img && !me && !sessionGardee() && !(window.CallItIA && CallItIA.ready())) return `<div class="row" style="justify-content:center;gap:10px 18px;flex-wrap:wrap"><button class="btn" data-act="ctrcompte" data-cm="creer" style="flex:none">${F('Créer mon compte gratuit')}</button><button class="linkbtn" data-act="ctrcompte" data-cm="connecter" style="flex:none">${F('Me connecter')}</button><span class="small" style="flex-basis:100%;text-align:center">${F('L’analyse complète (coins, bords, surface) est réservée aux comptes. Le compte est gratuit.')}</span></div>`;
  if (!window.CallItIA || !CallItIA.ready() || !CTR.img) return '';
  const r = CTR.ia && CTR.ia.img === CTR.img ? CTR.ia : null;
  // Avec des crédits (relais de CallIt!) : le prix de l'analyse est écrit à côté du bouton
  const cr = window.CallItCredits && CallItCredits.etat() && CallItIA.relais && CallItIA.relais() ? CallItCredits.cout(CallItIA.mode ? CallItIA.mode() : 'rapide', 0) : 0;
  if (!r) return `<div class="row" style="justify-content:center;gap:10px"><button class="btn" data-act="ctria" style="flex:none">✦ ${F('Analyse complète')}</button><span class="small" style="max-width:190px">${cr ? F('{0} crédits : coins, bords, surface, état et note estimée', cr) : F('Coins, bords, surface, état et note estimée')}</span></div>${ctrCaseGraders()}`;
  if (r.wait) return `<div class="small" style="text-align:center">${F('Examen de la carte…')}</div>`;
  if (r.err) return `<div class="small">${esc(r.err)}</div>`;
  const j = r.j || {}, S2 = x => typeof x === 'string' ? x.trim() : '';
  if (j.visible === false) return `<div class="small">${F('La photo ne montre pas assez bien la carte : reprends-la de près, nette et bien éclairée.')}</div>`;
  // Défauts des deux faces lues (avant le 28/11/2026 : seulement la face affichée, et le pli du recto manquait vu du verso)
  const fx = ctrIaFaces(), def = fx.map(({ j: jf, face }) => { const l = Array.isArray(jf.defauts) ? jf.defauts.map(S2).filter(Boolean) : [];
    return !l.length ? '' : fx.length > 1 ? F(face === 'recto' ? 'Recto : {0}' : 'Verso : {0}', l.join(', ')) : l.join(', '); }).filter(Boolean);
  const N = ctrNote(), tag = t => `<span class="ctr-tag ${t}">${F({ m: 'mesuré', e: 'estimé', v: 'à vérifier', c: 'corrigé par toi' }[t])}</span>`;
  /* Présentation validée par Jérémie le 28/11/2026 (maquette apercus/analyse-reorganisee) : la note et l'état en haut à côté de
     la carte, un critère par ligne (le détail en touchant la ligne), les explications repliées dans « Comment c'est calculé ».
     L'image partagée et la page du lien court gardent la présentation v25. */
  const zs = N.zooms.map((z, i) => ({ ...z, i }));
  const PI = ctrPsaInfo(N, fx);
  const rows = N.rows.map(([k, lab, sc, word, txt, t, plus]) => { const zt = zs.filter(z => z.k === k), zk = zt.slice(0, 4), z0 = zk[0];
    const th = z0 ? `<span class="ctr-th${zt.length > 1 ? ' n' : ''}"${zt.length > 1 ? ` data-n="${zt.length}" aria-label="${esc(F('{0} défauts', zt.length))}"` : ''} style="${ctrZoomBg(z0, 34)}">${zt.length > 1 ? '' : ctrRond(z0)}</span>` : '';
    const parDef = zk.some(z => z.q); // chaque défaut a sa phrase : la phrase de la ligne ne se répète pas
    return `<details class="ctr-ln"><summary>${CTR_PICTO[k]}<b class="ctr-lab">${F(lab)}${PI.lignes[k] ? `<small class="ctr-psa">${esc(PI.lignes[k].charAt(0).toUpperCase() + PI.lignes[k].slice(1))}${PI.lim && PI.lim.k === k ? `<em>${esc(F('PSA {0} au plus', PI.lim.cap))}</em>` : ''}</small>` : ''}</b><span class="ctr-w">${th}</span><span class="ctr-sc s${sc || 0}">${!sc ? '–' : k === 'surface' && sc > 1 ? `${sc - 1}–${sc}` : sc}<small>/5</small></span><span class="ctr-chev" aria-hidden="true">›</span></summary><div class="ctr-ln-in">${tag(t)}${txt && !parDef ? `<span>${esc(txt)}</span>` : ''}${plus || ''}${ctrZooms(zk)}</div></details>`; }).join('');
  const cc = N.cond, ce = N.etat, ccl = cc ? (['MT', 'NM'].includes(ce.k2) ? 'gain' : ['EX', 'GD'].includes(ce.k2) ? 'mid' : 'loss') : '';
  const same = N.hi >= 10 && !N.bl ? F('Même note chez toutes les sociétés, sauf Beckett (BGS) où un 10 PSA correspond à un 9,5.') : F('Même note chez toutes les sociétés : PSA, BGS, CGC, TAG, PCA, CCC, Collect Aura et GRAAD.');
  const sub = `${N.bl ? F('Black Label possible chez Beckett (BGS)') + ', ' : ''}${N.lo < N.hi ? F('plutôt {0} à {1}', N.lo, N.hi) : F(N.by === 'face' ? 'une seule face vue' : N.by === 'etat' || N.by === 'ctr' ? 'au mieux' : 'centrage seul : coins, bords et surface pas lus')}${ctrIaFaces().some(x => x && x.j && x.j.mk === true) ? ' · MK' : ''}`; // la raison est dans l'avis CallIt! (14/12/2026) ; MK = écriture ou encre (20/12/2026)
  return `<div class="ctr-full"><b style="font-size:var(--t-m)">${F('Analyse complète')}</b>
  <div class="ctr-hero"><div class="ctr-hero-bg" aria-hidden="true"></div><span class="ctr-hero-c"><button type="button" class="ctr-hero-img" data-act="ctrcarte" aria-label="${F('Agrandir')}"><img src="${esc(ctrSrc(CTR.img))}" alt=""></button></span><div><div class="small" title="${F('Note maximale espérée')}">PSA</div><div class="ctr-big"><b>${N.hi}</b><span class="small">${sub}</span></div>${cc ? `<span class="ctr-etat ${ccl}">${F('État')} <b>${cc}</b> ${ce.k === ce.k2 && UI !== 'en' ? F(CTR_COND_FR[ce.k]) : ctrEtatNom(ce, UI === 'en' ? 'en' : UI === 'fr' ? 'fr' : 'x', F)}</span>` : ''}${ctrCorrHero(N)}</div></div>
  ${ctr3d()}
  <div class="ctr-lns">${rows}</div>
  ${ctrGrader(N, fx)}
  ${ctrActions(ce && ce.k2)}
  <button class="linkbtn ctr-avis" data-act="ctravis">${F('Donner mon avis')}</button>
  <details class="ctr-calc"><summary><span>${F('Comment c’est calculé')}</span><span class="ctr-chev" aria-hidden="true">›</span></summary><div class="stack" style="gap:8px">
  <div class="small">${F('Centrage mesuré sur tes contours. Coins, bords et surface estimés sur photo, fiabilité : {0}. La surface se voit mal en photo, d’où sa fourchette. Les sociétés ne sont pas toutes aussi sévères : la note réelle peut varier d’un point.', esc(F(S2(j.fiabilite) || 'faible')))}</div>
  ${(() => { const f = Object.values(CTR.iaAll || {}).some(r => r && r.carte) && finitionCarte(BYKEY.get(CTR.key)); /* seulement si l'analyse a vraiment reçu la finition */ return f ? `<div class="small">${F(f.cristal ? 'Carte reconnue : {0}, carte « Cristal ». L’analyse sait que son holo cristal (cadre compris) n’est pas un défaut.' : f.texture ? 'Carte reconnue : {0}. L’analyse sait que sa surface texturée n’est pas un défaut.' : f.holo ? 'Carte reconnue : {0}. L’analyse sait que son holo n’est pas un défaut.' : 'Carte reconnue : {0}. L’analyse sait que ses bordures gauche et bas sont plus larges par design.', esc(f.nom + ' · ' + f.set))}</div>` : ''; })()}
  ${N.etat ? `<div class="small">${F('État : la grille Cardmarket, jamais meilleur que les coins, les bords et la surface. Deux états (NM/EX) : la carte est entre les deux. L’EX de Cardmarket correspond à peu près au « LP » des groupes américains.')}</div>` : ''}
  ${def.length ? `<div class="small"><b>${F('Défauts')}</b> ${esc(def.join(' · '))}</div>` : ''}
  <div class="small">${same}</div><details class="ctr-grids"><summary>${F('Leurs grilles en bref')}</summary><div class="ctr-grid">${CTR_GRIDS.map(([n, t, u]) => `<b>${n}</b><span>${F(t)} <a href="${u}" target="_blank" rel="noopener">${F('Grille officielle')}</a></span>`).join('')}</div><div class="small" style="color:var(--muted)">${F('Les notes au-dessus du 10 Gem Mint (Pristine, Black Label, 10+) dépendent de détails invisibles sur une photo : CallIt! ne les promet pas.')}</div></details></div></details></div>`;
}
/* Avis CallIt! (« Avis du grader » au départ ; Jérémie, 13/12/2026 : « en plus de la note, une réponse en tant que grader : la surface ne semble pas très
   propre, on dirait un poil ou une rayure, à confirmer avec d'autres angles et photos, et la personne peut choisir d'en
   rajouter »). Écrit à partir de la lecture déjà faite, sans nouvelle demande à l'IA : même lecture = même avis. Le bouton
   mène à l'Analyse poussée (lampe sur le côté, gros plans) seulement s'il reste quelque chose à confirmer. */
// Ce que veut dire chaque niveau de défaut (live.js, PSA_PLAF), en mots de la grille PSA
const CTR_PSA_QUOI = {
  plis: { leger: 'un pli léger', net: 'un pli', plusieurs: 'plusieurs plis' },
  coins_niveau: { tres_leger: 'un très léger blanchi sur un ou deux coins', leger: 'des coins légèrement effilochés', effiloches: 'des coins effilochés', debut_arrondi: 'des coins qui commencent à s’arrondir', leg_arrondis: 'des coins légèrement arrondis', arrondis: 'des coins arrondis', tres_abimes: 'des coins très abîmés' },
  bords_niveau: { points: 'quelques points blancs sur les bords', points_nets: 'des points blancs nets sur les bords', encoches: 'de petites encoches sur les bords', eclats: 'des éclats sur les bords', usure_nette: 'des bords nettement usés' },
  surface_niveau: { usure_legere: 'une légère usure de surface', une_rayure: 'une rayure fine', rayures: 'plusieurs rayures légères', eraflures: 'des éraflures' },
  degats: { bosse: 'une bosse', bosses: 'plusieurs bosses', ecriture: 'de l’écriture ou de l’encre', dechirure: 'une petite déchirure', trou: 'un trou', eau: 'un dégât d’eau', dechirure_grande: 'une grande déchirure', manque: 'un morceau ou une couche de papier en moins' },
};
// Mots courts sous chaque critère de la liste (14/12/2026, « plus homogène », sans « PSA x au plus » à chaque ligne)
const CTR_PSA_COURT = {
  plis: { leger: 'Un pli léger', net: 'Un pli', plusieurs: 'Plusieurs plis' },
  coins_niveau: { tres_leger: 'Très léger blanchi sur 1 ou 2 coins', leger: 'Légèrement effilochés', effiloches: 'Effilochés', debut_arrondi: 'Début d’arrondi', leg_arrondis: 'Légèrement arrondis', arrondis: 'Arrondis', tres_abimes: 'Très abîmés' },
  bords_niveau: { points: 'Quelques points blancs', points_nets: 'Points blancs nets', encoches: 'Petites encoches', eclats: 'Éclats', usure_nette: 'Nettement usés' },
  surface_niveau: { usure_legere: 'Légère usure', une_rayure: 'Une rayure fine', rayures: 'Plusieurs rayures légères', eraflures: 'Éraflures' },
  degats: { bosse: 'Une bosse', bosses: 'Plusieurs bosses', ecriture: 'Écriture ou encre', dechirure: 'Petite déchirure', trou: 'Un trou', eau: 'Dégât d’eau', dechirure_grande: 'Grande déchirure', manque: 'Morceau ou couche de papier en moins' },
};
const CTR_OU = [['en haut à gauche', 'en haut', 'en haut à droite'], ['à gauche', 'au centre', 'à droite'], ['en bas à gauche', 'en bas', 'en bas à droite']];
/* Ce que la grille PSA dit de chaque critère (14/12/2026, Jérémie : « justifier la note : avec cette rayure, selon les critères
   PSA, la carte ne peut pas dépasser… », puis « tout dans un seul bloc ») : une petite ligne sous chaque critère de la liste,
   et le critère qui fixe la note pour l'avis CallIt!. Limites : PSA_PLAF de live.js (CallItPSA). */
/* Photo trop petite pour juger une face (22/12/2026, Gengar Fossile de Jérémie : « j'ai encore les défauts que sur le verso »,
   recto de 332 × 590 px, carte large de 270 px soit 0,23 mm par pixel : aucun point blanc ni rayure fine ne s'y voit, et
   l'analyse rendait « 0 défaut au recto » sans rien dire). Sous 350 px de large pour la carte, on le dit. */
function ctrPetite(f) {
  const c = window.CallItRedresse && CallItRedresse.contour && CallItRedresse.contour(f); if (!c || !Array.isArray(c.q) || c.q.length < 4) return false;
  const d = (a, b) => Math.hypot((a[0] - b[0]) * c.w, (a[1] - b[1]) * c.h); return Math.min(d(c.q[0], c.q[1]), d(c.q[1], c.q[2])) < 350;
}
function ctrPsaInfo(N, fx) {
  const S2 = x => typeof x === 'string' ? x.trim() : '', ou = (x, y) => F(CTR_OU[y < 33 ? 0 : y > 66 ? 2 : 1][x < 33 ? 0 : x > 66 ? 2 : 1]);
  const PL = (window.CallItPSA || {}).PLAF || {};
  const pire = k => { let r = null; fx.forEach(({ j, face }) => { const lev = S2(j[k]), cap = (PL[k] || {})[lev]; if (cap && (!r || cap < r.cap)) r = { k, lev, cap, face }; }); return r; };
  /* 21/12/2026 (Jérémie : « 7 à 8 avec 7 défauts ?! », 3 coins relevés mais « sur 1 ou 2 coins » écrit) : de minuscules points
     blancs (0,3 mm au plus) sur 3 ou 4 coins donnent aussi 8 (zonesGroupe de live.js) ; le texte dit alors combien de coins. */
  const nbCoins = r => { if (r.k !== 'coins_niveau' || !['tres_leger', 'leger'].includes(r.lev)) return 0; const f = fx.find(x => x.face === r.face), z = f && f.j.zones_lues && f.j.zones_lues.coins;
    const v = z && typeof z === 'object' ? Object.values(z).map(S2).filter(x => x && x !== 'net' && x !== 'cache') : [];
    return v.length && v.every(x => x === 'pointe' || (r.lev === 'tres_leger' && x === 'blanchi')) ? v.length : 0; };
  const nom = r => nbCoins(r) >= 3 ? F('de minuscules points blancs sur {0} coins', nbCoins(r)) : F((CTR_PSA_QUOI[r.k] || {})[r.lev] || '');
  const dit = r => F(r.face === 'verso' ? '{0} au verso, PSA {1} au plus' : '{0}, PSA {1} au plus', nom(r), r.cap);
  const ctrR = agFace('recto'), ctrV = agFace('verso'), cs = [[ctrR, 'recto'], [ctrV, 'verso']].filter(x => x[0]).sort((a, b) => a[0].psa - b[0].psa)[0];
  const ecart = r => { const d = Math.max(Math.abs(r.lr - 50), Math.abs(r.tb - 50)); return `${50 + d}/${50 - d}`; };
  const lignes = {}, court = r => (nbCoins(r) >= 3 ? F('Minuscules points blancs sur {0} coins', nbCoins(r)) : F((CTR_PSA_COURT[r.k] || {})[r.lev] || '')) + (r.face === 'verso' ? ' ' + F('(verso)') : '');
  if (cs) lignes.ctr = cs[0].psa >= 10 ? F('Bien centré ({0})', ecart(cs[0])) : ecart(cs[0]) + (cs[1] === 'verso' ? ' ' + F('(verso)') : '');
  const co = pire('coins_niveau'), bo = pire('bords_niveau');
  /* « Aucun défaut relevé » seulement si la note du critère est 5/5 sur chaque face ; sinon le constat court de la face la moins
     bonne (14/12/2026 : surface « Aucun défaut relevé » mais 3–4/5 sur une vraie analyse) */
  const lu = k => { const f = fx.filter(({ j }) => +((j.notes || {})[k]) >= 1).sort((a, b) => a.j.notes[k] - b.j.notes[k])[0]; if (!f) return '';
    if (+f.j.notes[k] >= 5) return F('Aucun défaut relevé');
    const cl = ((f.j.courts || {})[UI] || (f.j.courts || {}).fr || {})[k], t = S2(cl) || S2(f.j[k]);
    return t ? t.replace(/\.$/, '') + (f.face === 'verso' ? ' ' + F('(verso)') : '') : F('Petite usure'); };
  lignes.coins = co ? court(co) : lu('coins');
  lignes.bords = bo ? court(bo) : lu('bords');
  const su = [pire('degats'), pire('plis'), pire('surface_niveau')].filter(Boolean).sort((a, b) => a.cap - b.cap);
  const tD = (window.CallItPSA || {}).tacheDouteuse || (() => false);
  const ta = fx.map(({ j, face }) => ({ t: S2(j.taches), face, d: tD(j) })).find(x => (x.t === 'legere' && !x.d) || x.t === 'nette');
  const tCap = ta ? (ta.face === 'verso' ? (ta.t === 'nette' ? 4 : 7) : 3) : 10;
  const sl = su.map(court); if (fx.some(({ j }) => j.mk === true)) sl.push(F(CTR_PSA_COURT.degats.ecriture)); if (ta) sl.push(F('Une tache') + (ta.face === 'verso' ? ' ' + F('(verso)') : ''));
  // « Légère usure, une tache » : minuscule après la virgule (14/12/2026, « Légère usure, Une tache »)
  lignes.surface = sl.length ? sl.map((x, i) => i ? x.charAt(0).toLocaleLowerCase() + x.slice(1) : x).join(', ') : lu('surface');
  const lim = [cs && cs[0].psa < 10 ? { cap: cs[0].psa, n: 'le centrage', q: ecart(cs[0]), k: 'ctr' } : null, co && { cap: co.cap, n: 'les coins', q: nom(co), k: 'coins' }, bo && { cap: bo.cap, n: 'les bords', q: nom(bo), k: 'bords' },
    su[0] && { cap: su[0].cap, n: 'la surface', q: nom(su[0]), k: 'surface' }, ta && { cap: tCap, n: 'la surface', q: F('une tache'), k: 'surface' }].filter(Boolean).sort((a, b) => a.cap - b.cap)[0];
  const poil = fx.flatMap(({ j }) => Array.isArray(j.traits_poil) ? j.traits_poil : [])[0];
  return { lignes, lim, poil: poil ? ou(+poil.x, +poil.y) : null };
}
/* Avis CallIt! : court (14/12/2026, « trop de texte ») : pourquoi cette note, ce qui reste à confirmer, puis prix et verdict.
   Le détail par critère est dans la liste juste en dessous. */
function ctrGrader(N, fx) {
  const S2 = x => typeof x === 'string' ? x.trim() : '', PI = ctrPsaInfo(N, fx), ph = []; // le titre n'est plus à côté du chiffre (14/12/2026 : « trop gros sur deux lignes »)
  if (PI.lim) ph.push(F('Note maximale espérée PSA {0} : comme chez PSA, la note suit le pire défaut, ici {1} ({2}).', N.hi, F(PI.lim.n), PI.lim.q));
  else ph.push(F('Note maximale espérée : PSA {0}.', N.hi));
  if (fx.some(({ j }) => j && j.mk === true)) ph.push(F('Écriture ou encre : 2 notes de moins, PSA ajoute la mention MK.'));
  if (N.by === 'face') ph.push(F('Une seule face vue : ajoute l’autre face pour une note complète.'));
  let doute = false;
  if (PI.poil) { doute = true; ph.push(F('On dirait un poil ou une rayure {0} : à confirmer avec d’autres angles.', PI.poil)); }
  const dv = [...new Set(fx.flatMap(({ j }) => (Array.isArray(j.defauts) ? j.defauts : []).map(S2).filter(d => d && /vérifier|confirmer|check|verific|prüfen/i.test(d) && !/poil|hair|pelo|haar/i.test(d))))];
  if (dv.length) { doute = true; ph.push(F('À confirmer : {0}.', dv[0])); }
  const ca = [...new Set(fx.flatMap(({ j }) => (Array.isArray(j.caches) ? j.caches : []).map(S2).filter(Boolean)))];
  if (ca.length) { doute = true; ph.push(F('Une partie est cachée ({0}) : refais la photo sans rien devant.', ca[0])); }
  if (N.rows.some(r => r[0] !== 'ctr' && !r[2])) doute = true;
  ctrGrader.doute = doute; // « Ajouter des photos » est dans la liste des actions, sous le bouton Partager (ctrActions)
  return `<div class="ctr-grader"><p><b>${F('Avis CallIt! :')}</b> ${esc(ph.join(' '))}</p>${ctrPrixGrader(N)}</div>`;
}
/* Prix brut contre prix gradé, puis verdict (Jérémie, 13/12/2026 : « en RAW vaut actuellement X sur une moyenne de 5 offres,
   contre les prix sur les notes espérées, et rendre un verdict »). Source : la recherche eBay de la fiche (/api/ebay/annonces,
   gardée 6 h). Brut = moyenne des 5 annonces non gradées les moins chères (sans les copies à moins du quart du prix du milieu) ;
   gradé = prix moyen demandé par note PSA. Ce sont des prix DEMANDÉS, pas des ventes : c'est écrit. */
const CTR_PRIX = new Map();
function ctrPrixGrader(N) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c) return '';
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, v = PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', k = c.key + '|' + m + '|' + v;
  let d = CTR_PRIX.get(k);
  if (d === undefined) {
    CTR_PRIX.set(k, null);
    fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c), m, sport: SPORT_ON ? '1' : '0', v }))
      .then(r => r.ok ? r.json() : false).catch(() => false).then(x => { CTR_PRIX.set(k, x || false); if (document.querySelector('.ctr-grader')) render(); });
    d = null;
  }
  if (d === null) return `<p class="small ctr-grader-prix">${F('Je compare avec les prix sur eBay…')}</p>`;
  const cur = d && d.devise, e = x => x != null && cur ? enEur(+x, cur) : null;
  /* Prix bruts (15/12/2026, vraies analyses du 14/12 : Gengar 1 874 € sur 2 annonces, Mackogneur 1re édition à 14 €) :
     l'édition de la carte analysée compte (titre « 1st edition »…), les annonces à plus de 3 fois ou moins du tiers de la
     cote CallIt! sont écartées, et sous 3 annonces on garde la cote. */
  const ed1 = !!(CTR.first && (c.f & 2)), PREM = /\b(1st|first)[\s-]*ed|\b1\s*(re|ère|ere|a|e)?\s*[ée]d|[ée]dition[\s-]*1\b|\b1\.?\s*auflage|prima\s*edizione|primera\s*edici/i;
  const cote0 = price(c), cote = cote0 != null ? cote0 * (ed1 ? CTR_FIRST_K : 1) : null;
  const liste = d && Array.isArray(d.liste) ? d.liste.filter(i => PREM.test(i.titre || '') === ed1).map(i => e(i.prix)).filter(x => x != null && (cote == null || (x <= 3 * cote && x >= cote / 3))) : [];
  const parAnn = liste.length >= 3, brut = parAnn ? liste.reduce((a, b) => a + b, 0) / liste.length : cote;
  if (brut == null) return '';
  // Prix gradés : ceux de la 1re édition pour une 1re édition (psa1) ; la médiane par société seulement sur 2 annonces ou plus
  const P = d && (ed1 ? d.psa1 : d.psa) || {};
  const gr = g => { const o = (P[g] || {}).moy != null ? { p: e(P[g].moy), n: P[g].n } : !ed1 && d && (((d.notes || {}).PSA || {})[g] || {}).med != null && d.notes.PSA[g].n >= 2 ? { p: e(d.notes.PSA[g].med), n: d.notes.PSA[g].n } : null; return o && o.p != null ? o : null; };
  // Frais de PSA (on compare des prix PSA) : PSA facture selon la valeur déclarée, c.-à-d. le prix de la carte une fois notée
  // (palier de GRADE_CO, 13/12/2026 : avant, la société la moins chère et la valeur brute, ~22 € « trop peu » pour Jérémie)
  const psaCo = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], fraisDe = v => { const f = psaCo ? gradeTier(psaCo, v) : null; return f == null ? null : f + GRADE_SHIP; };
  const lo = Math.max(1, Math.round(N.lo)), hi = Math.max(lo, Math.round(N.hi));
  const notes = [...new Set([lo, hi])].map(g => ({ g, o: gr(g) }));
  // Une note plus basse plus chère que la note du dessus (Dracolosse : PSA 7 à 2 853 € contre PSA 8 à 801 €) : ce ne sont pas les mêmes cartes
  if (notes.length === 2 && notes[0].o && notes[1].o && notes[0].o.p > notes[1].o.p) notes[0].o = null;
  const vus = notes.filter(x => x.o);
  const fr = vus.length ? fraisDe(vus[vus.length - 1].o.p) : fraisDe(brut);
  // Les chiffres sur une ligne (règle CallIt!) : brut, prix gradé(s), frais
  const cases = [[F('En brut'), eur(brut)], ...vus.map(x => ['PSA ' + x.g, eur(x.o.p)]), ...(fr != null ? [[F('Frais PSA + envoi'), eur(fr)]] : [])]; // le coût de la gradation, pas un prix (17/12/2026, Jérémie : « ils sortent d'où les 62 € de gradation ? »)
  const gain = x => { const f = x && x.o ? fraisDe(x.o.p) : null; return f != null ? x.o.p - f - brut : null; }, gLo = gain(notes[0]), gHi = gain(notes[notes.length - 1]);
  let verdict;
  if (gHi == null) verdict = F('Pas assez d’annonces gradées PSA {0} pour trancher.', hi);
  else if (gLo != null && gLo > 0) verdict = F('ça vaut le coup, même en PSA {0} elle vaudrait environ {1} de plus qu’en brut.', lo, eur(gLo));
  else if (gHi > 0) verdict = lo < hi ? F('à tenter seulement pour un PSA {0} (environ {1} de plus), en PSA {2} tu y perds.', hi, eur(gHi), lo) : F('ça vaut le coup, environ {0} de plus qu’en brut.', eur(gHi));
  else verdict = F('garde-la ou vends-la en brut, la gradation coûterait plus qu’elle ne rapporte.');
  return `<div class="ctr-prix3">${cases.map(([l, v]) => `<span><small>${esc(l)}</small><b class="num">${esc(v)}</b></span>`).join('')}</div><p class="ctr-grader-prix"><b>${F('Verdict')} : ${esc(verdict.charAt(0).toLocaleLowerCase() + verdict.slice(1))}</b></p><p class="small ctr-grader-src">${parAnn ? F('Moyenne de {0} annonces eBay, pas des ventes.', liste.length) : vus.length ? F('En brut : cote CallIt!. Gradé : prix demandés sur eBay, pas des ventes.') : F('Cote CallIt!, pas assez d’annonces eBay.')}</p>`;
}
/* Défauts validés ou retirés par le propriétaire (defauts.js). Sur son propre écran (29/11/2026, Jérémie) : plus de
   « Corrigée par toi » (il n'a pas de raison de se mentir), mais ses corrections restent visibles, avec la note de l'appli
   d'avant ses corrections. L'image partagée et le lien court gardent « Corrigée par le propriétaire ».
   Le bouton ouvre l'écran « Vérifier les défauts » : un défaut à la fois, sur la grande carte et sa nébuleuse. */
function ctrCorrHero(N) {
  if (!window.CallItDefauts) return '';
  // les défauts de l'analyse + ceux ajoutés par la personne (30/11/2026 : « 4 » à côté de « 3 ajoutés » prêtait à confusion)
  const nb = ctrIaFaces(true).reduce((a, x) => a + (Array.isArray(x.j.zones) ? x.j.zones.length : 0), 0) + ((N.corr || {}).ajoutes || 0), C = N.corr;
  let app = '';
  if (C && C.n) {
    const bouts = [C.retires && F(C.retires > 1 ? '{0} retirés' : '{0} retiré', C.retires), C.confirmes && F(C.confirmes > 1 ? '{0} confirmés' : '{0} confirmé', C.confirmes), C.ajoutes && F(C.ajoutes > 1 ? '{0} ajoutés' : '{0} ajouté', C.ajoutes), C.deplaces && F(C.deplaces > 1 ? '{0} déplacés' : '{0} déplacé', C.deplaces)].filter(Boolean);
    const avant = C.hi !== N.hi || C.lo !== N.lo ? ` · ${F('Avant tes corrections : {0}', C.lo < C.hi ? `${C.lo}-${C.hi}` : C.hi)}` : '';
    app = `<div class="ctr-corr-l small">${F('Tes corrections : {0}', bouts.join(', '))}${avant}</div>`;
  }
  // 22/12/2026 : photo trop petite pour une face analysée, dit en une ligne (ctrPetite)
  const pt = ctrIaFaces(true).map(x => x.face).filter(ctrPetite);
  if (pt.length) app += `<div class="ctr-corr-l small">${F(pt.length > 1 ? 'Photos trop petites pour voir les petits défauts' : pt[0] === 'verso' ? 'Photo du verso trop petite pour voir les petits défauts' : 'Photo du recto trop petite pour voir les petits défauts')}</div>`;
  return `${app}<button type="button" class="btn ctr-dv-open" data-act="ctrdefauts">${nb ? `${F('Vérifier les défauts')} <span class="ctr-dv-nb">${nb}</span>` : F('Ajouter un défaut')}</button>`;
}
/* Grande carte de l'analyse, sur ordinateur seulement (28/11/2026, idée de Jérémie) : la carte de l'écran d'attente, sur sa
   nébuleuse, à faire tourner à la souris (attente-analyse.js, CallItAttente.vitrine). Sur téléphone, la petite carte reste (CSS).
   L'emplacement est vide dans le HTML : la vitrine y est posée après chaque rendu, sans être refaite. */
const ctrFacesVues = () => { const o = {}; for (const k of ['recto', 'verso']) { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img) o[k] = { img: f.img, L: f.L }; } return o; };
function ctr3d() {
  if (!window.CallItAttente || !CallItAttente.vitrine || !CTR.img) return '';
  const t = F('Clique ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter'); // loupe : loupe-carte.js (13/12/2026)
  return `<div class="ctr-3dw"><div class="ctr-vit" aria-label="${esc(t)}"></div><div class="small">${t}</div></div>`;
}
/* Sur téléphone, la note et la petite carte sont posées sur la nébuleuse de l'Analyse, aux couleurs de la carte (14/12/2026,
   Jérémie : « on met pas l'image dans la nébuleuse ? », la page lui semblait « fade et sans relief »). Rien ne bouge de place. */
new MutationObserver(() => {
  const bg = document.querySelector('.ctr-hero-bg:empty'); if (!bg || !window.CallItAttente || !CallItAttente.nebuleuse || matchMedia('(min-width: 900px)').matches) return;
  bg.appendChild(document.createElement('i')); // plus « vide » : une seule nébuleuse par rendu
  CallItAttente.nebuleuse(bg.parentNode, bg, CTR.img ? ctrSrc(CTR.img) : null, () => bg.isConnected);
}).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
new MutationObserver(() => {
  const h = document.querySelector('.ctr-vit:empty'); if (!h || !window.CallItAttente || !matchMedia('(min-width: 900px)').matches) return;
  CallItAttente.vitrine(h, { faces: ctrFacesVues(), devant: 'recto' });
}).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
/* Offres Cardmarket de la carte analysée (28/11/2026) : même lien que l'onglet Prix de la fiche (cmProductUrl), filtré sur
   l'état trouvé par l'analyse (minimum) et sur la langue de la carte. CallIt! ne lit pas les offres, et ce n'est pas un lien
   partenaire : s'il le devient, l'écrire à côté. Langue : celle choisie pour le partage, sinon celle de l'exemplaire de la
   collection, sinon celle des noms de cartes (langue de l'appli), sinon la première des langues affichées. */
/* Les actions sous l'analyse (17/12/2026, Jérémie : « les 4 boutons posés comme ça je trouve ça moche ») : un seul bouton,
   Partager, puis une liste à fines séparations (À grader ?, offres Cardmarket, Ajouter des photos, avis des visiteurs),
   chaque ligne avec sa précision à côté, au lieu de quatre boutons de tailles et de places différentes. */
function ctrActions(cond) {
  const L = [], ligne = (attrs, t, d, fin) => `<${attrs[0]} class="ctr-act" ${attrs[1]}><span class="ctr-act-t"><b>${t}</b>${d ? `<span class="small">${d}</span>` : ''}</span><span class="ctr-act-f" aria-hidden="true">${fin || '›'}</span></${attrs[0]}>`;
  if (window.CTR_COURT) L.push(ligne(['a', 'href="#/a-grader"'], F('À grader ?'), ''));
  // Une seule face analysée : proposer l'autre tout de suite (Jérémie, 20/12/2026 : « il m'a pas proposé de mettre le verso »)
  { const fa = ctrIaFaces().map(x => x.face); if (fa.length === 1) L.unshift(ligne(['a', 'href="#/scanner"'], F(fa[0] === 'recto' ? 'Ajouter le verso' : 'Ajouter le recto'), F('Pour une note complète'))); }
  const cm = ctrCmInfo(cond); if (cm) L.push(ligne(['a', `href="${cm.url}" target="_blank" rel="noopener"`], F('Offres Cardmarket'), `${esc(cm.info)} · ${F('lien externe, sans commission')}`, '↗'));
  if (ctrGrader.doute) L.push(ligne(['a', 'href="#/scanner"'], F('Ajouter des photos'), F('Lampe ou gros plans, pour confirmer')));
  { const c = CTR.key && BYKEY.get(CTR.key), sig = ctrAuthSignal(), t = authCourt(c).map(x => F(x[0]));
    L.push(ligne(['button', 'type="button" data-act="ctrauth"'], F('Vérifier l’authenticité') + (sig ? ` <span class="au-pill">${F('À vérifier')}</span>` : ''), sig ? F(sig.t) : F('{0}, {1} et {2}', t[0], t[1].charAt(0).toLowerCase() + t[1].slice(1), t[2].charAt(0).toLowerCase() + t[2].slice(1)))); }
  const av = ctrAvisBtn(); if (av) L.push(av.replace('class="btn"', 'class="ctr-act"').replace(/>(.*)<\/button>$/, (m, t) => `><span class="ctr-act-t"><b>${t}</b></span><span class="ctr-act-f" aria-hidden="true">›</span></button>`));
  return `<div class="ctr-actions"><button class="btn${window.CTR_COURT ? ' primary' : ''}" data-act="ctrshare">${icon('share', 16)} ${F('Partager mon analyse')}</button>${L.length ? `<div class="ctr-act-l">${L.join('')}</div>` : ''}</div>`;
}
function ctrCmInfo(cond) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.cm || COND_RANK[cond] == null) return null;
  const own = collection.find(it => it.key === c.key), cands = [CTR.lang, own && own.lang, S.nameLang, ...(visibleLangs(c).length ? visibleLangs(c) : c.langs)];
  const l = cands.find(x => x && (c.langs.includes(x) || (x === CTR.lang && CTR.key === c.key)) && CM_LANG[x]);
  return { url: cmProductUrl(c, l ? [l] : [], cond), info: [cond === 'MT' ? 'Mint' : F('{0} ou mieux', cond), l ? F(LANG[l].name) : F('Toutes les langues')].join(' · ') };
}
function ctrCmLien(cond) {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.cm || COND_RANK[cond] == null) return '';
  const own = collection.find(it => it.key === c.key), cands = [CTR.lang, own && own.lang, S.nameLang, ...(visibleLangs(c).length ? visibleLangs(c) : c.langs)];
  const l = cands.find(x => x && (c.langs.includes(x) || (x === CTR.lang && CTR.key === c.key)) && CM_LANG[x]);
  const info = [cond === 'MT' ? 'Mint' : F('{0} ou mieux', cond), l ? F(LANG[l].name) : F('Toutes les langues')].join(' · ');
  return `<div class="row ctr-cm"><a class="btn" href="${cmProductUrl(c, l ? [l] : [], cond)}" target="_blank" rel="noopener" style="flex:none">${F('Offres Cardmarket')}</a><span class="small"><b>${esc(info)}</b><br>${F('lien externe, sans commission')}</span></div>`;
}
/* Photo de la carte en adresse courte (blob:) pour l'affichage. La carte redressée garde jusqu'à 1 600 px de large, soit 1 à
   2 Mo de texte en data: : la recopier dans la page à chaque rendu (photo, vignettes, loupe) rendait l'écran 3 fois plus lent.
   Les 8 dernières photos seulement. */
const CTR_SRC = new Map();
function ctrSrc(u) {
  if (typeof u !== 'string' || !u.startsWith('data:')) return u || '';
  let o = CTR_SRC.get(u); if (o) return o;
  const i = u.indexOf(','), head = u.slice(5, i); if (i < 0 || !/;base64$/.test(head)) return u;
  try {
    const bin = atob(u.slice(i + 1)), a = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    o = URL.createObjectURL(new Blob([a], { type: head.split(';')[0] || 'image/jpeg' }));
  } catch (e) { return u; }
  if (CTR_SRC.size >= 8) { const [k0, v0] = CTR_SRC.entries().next().value; CTR_SRC.delete(k0); URL.revokeObjectURL(v0); }
  CTR_SRC.set(u, o); return o;
}
/* Vignette zoomée d'une zone de la photo (carte redressée, rapport 63/88) : même cadrage que l'image partagée.
   La toucher l'ouvre en grand (ctrZoomView) ; z.i : sa place dans ctrNote().zooms. */
/* 15/12/2026 (Jérémie : « entourer à chaque fois le défaut en le mettant bien centré sur le cercle, avec des codes couleurs
   selon le type ») : la vignette n'est plus recalée dans la photo, le défaut reste donc au centre même sur un bord, et un
   cercle de la couleur de son type l'entoure. Un morceau de bord usé sur sa longueur (z.large) a un ovale allongé en pointillés. */
const ctrZoomBox = z => { const hw = z.t / 100, hh = Math.min(0.5, hw * 63 / 88); return { hw, hh, cx: z.x / 100, cy: z.y / 100 }; };
const CTR_TYPES_DEF = { degat: 'Gros dégât', usure: 'Usure blanche', pli: 'Pli', ray: 'Rayure', tache: 'Tache', doute: 'À vérifier' };
const ctrTypeDef = z => CTR_TYPES_DEF[z.type] ? z.type : '';
// Fond d'une vignette carrée de c px, centrée sur le défaut
const ctrZoomBg = (z, c) => { const { hw, hh, cx, cy } = ctrZoomBox(z), w = c / (2 * hw), h = c / (2 * hh); return `background-image:url('${esc(ctrSrc(z.img))}');background-size:${w.toFixed(1)}px ${h.toFixed(1)}px;background-position:${(c / 2 - cx * w).toFixed(1)}px ${(c / 2 - cy * h).toFixed(1)}px`; };
// Usure qui court le long d'un bord (z.large) : ovale allongé en pointillés, dans le sens du bord le plus proche (20/12/2026)
const ctrLong = z => Math.min(z.x, 100 - z.x) <= Math.min(z.y, 100 - z.y) ? 'v' : 'h';
const ctrRond = z => !ctrTypeDef(z) ? '' : z.large ? `<i class="ctr-rond lg ${ctrLong(z)} t-${z.type}${z.face === 'verso' ? ' dos' : ''}"></i>` : `<i class="ctr-rond t-${z.type}${z.cas ? ' g' : ''}${z.face === 'verso' ? ' dos' : ''}"></i>`;
function ctrZooms(zs) {
  if (!zs.length) return '';
  return `<div class="ctr-defs">${zs.map(z => { const ty = ctrTypeDef(z);
    return `<div class="ctr-def${ty ? ' t-' + ty : ''}"><button type="button" class="ctr-zoom" data-act="ctrzv" data-i="${z.i}" aria-label="${F('Agrandir')}" style="${ctrZoomBg(z, 52)}">${ctrRond(z)}</button><span>${ty ? `<b>${F(CTR_TYPES_DEF[ty])}</b>` : ''}${z.q ? `<span>${esc(z.q)}</span>` : ''}</span></div>`; }).join('')}</div>`;
}
// zs : les défauts d'une annonce eBay (annonce-etat.js) ; sinon ceux de l'analyse affichée
function ctrZoomView(i, zs) {
  const N = zs ? null : ctrNote(), z = zs ? zs[i] : N.zooms[i]; if (!z) return;
  const row = zs ? [z.k, { coins: 'Coins', bords: 'Bords', surface: 'Surface' }[z.k], null, 'À vérifier', ''] : N.rows.find(r => r[0] === z.k), im = new Image();
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight, { hw, hh, cx, cy } = ctrZoomBox(z);
    const sw = 2 * hw * W, sh = 2 * hh * H, k = Math.min(4, 1400 / Math.max(sw, sh)), cv = document.createElement('canvas');
    cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#101014'; g.fillRect(0, 0, cv.width, cv.height);
    // la zone peut dépasser la photo (défaut sur un bord) : on ne dessine que la partie qui existe
    const x0 = (cx - hw) * W, y0 = (cy - hh) * H, ax = Math.max(0, x0), ay = Math.max(0, y0), bx = Math.min(W, x0 + sw), by = Math.min(H, y0 + sh);
    if (bx > ax && by > ay) g.drawImage(im, ax, ay, bx - ax, by - ay, (ax - x0) * k, (ay - y0) * k, (bx - ax) * k, (by - ay) * k);
    if (ctrTypeDef(z) && z.large) { const col = getComputedStyle(document.documentElement).getPropertyValue((z.face === 'verso' ? '--dos-' : '--def-') + z.type).trim() || '#fff', lw = Math.max(2, cv.width / 230), v = ctrLong(z) === 'v';
      const w = cv.width * (v ? 0.4 : 0.86), h = cv.height * (v ? 0.86 : 0.4), x = (cv.width - w) / 2, y = (cv.height - h) / 2, r = Math.min(w, h) / 2;
      const trace = () => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      trace(); g.setLineDash([lw * 3, lw * 2]); g.lineWidth = lw * 1.5; g.strokeStyle = col; g.stroke(); g.setLineDash([]); }
    else if (ctrTypeDef(z)) { const col = getComputedStyle(document.documentElement).getPropertyValue((z.face === 'verso' ? '--dos-' : '--def-') + z.type).trim() || '#fff', r = cv.width * (z.cas ? 0.4 : 0.25), lw = Math.max(2, cv.width / 230);
      g.beginPath(); g.arc(cv.width / 2, cv.height / 2, r, 0, 7); g.lineWidth = lw * 1.5; g.strokeStyle = col; g.setLineDash([lw * 3, lw * 2]); g.stroke(); g.setLineDash([]); }
    const d = document.createElement('dialog'); d.className = 'ph-view ctr-zv';
    d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${F('Fermer')}"></button>${row ? `<div class="ctr-zv-cap"><b>${F(row[1])} · ${ctrTypeDef(z) ? F(CTR_TYPES_DEF[z.type]) : F(row[3])}</b>${z.q || row[4] ? `<span>${esc(z.q || row[4])}</span>` : ''}</div>` : ''}</form>`;
    d.querySelector('.ph-view-in').appendChild(cv);
    document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', () => d.close()); d.showModal();
  };
  im.src = z.img;
}
const CTR_PICTO = (() => { const sv = b => `<svg class="ctr-pic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
  return { ctr: sv('<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="6" width="8" height="12" rx="1" stroke-dasharray="2 2"/>'), coins: sv('<path d="M4 12V7a3 3 0 0 1 3-3h5M20 12v5a3 3 0 0 1-3 3h-5"/>'),
    bords: sv('<rect x="5" y="2.5" width="14" height="19" rx="2" opacity=".35"/><path d="M5 6v12" stroke-width="3"/>'), surface: sv('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>') }; })();
/* Note estimée de l'analyse complète (écran) : centrage MESURÉ sur les contours validés, coins/bords/surface ESTIMÉS par l'IA
   sur la photo (la face la plus abîmée l'emporte), puis l'équivalent par société. Même règle que l'image partagée. */
const CTR_UNE_FACE = 8; // plafond PSA quand une seule face a été vue
/* Ce qui bloque la note quand l'état la limite : le défaut au plafond PSA le plus bas (pli, tache…), sinon le critère le plus bas.
   Sans ça, « PSA 3 » à côté de 3 critères en vert ne s'explique pas. */
const CTR_LIM = { degats: 'limitée par un gros dégât', plis: 'limitée par le pli', taches: 'limitée par une tache', coins_niveau: 'limitée par les coins', bords_niveau: 'limitée par les bords', surface_niveau: 'limitée par la surface', nombre: 'limitée par le nombre de défauts' };
// À note égale, la face où l'IA a vu un défaut (points blancs du dos, coin effiloché…) donne le texte : sinon « coins propres » du recto cache le dos
const ctrDefaut = (j, k) => { const v = String((j || {})[k + '_niveau'] || ''); return !!v && !/^parfait/.test(v); };
/* Pour départager deux faces à note égale : un défaut nommé (niveau autre que « parfait ») compte, puis un défaut pointé sur la
   photo (« zones »). Gengar du 28/11/2026 : les deux faces en « très léger », le recto disait « propres » et seul le verso
   montrait un coin blanchi ; c'est le verso qui doit donner le texte de la ligne Coins. */
// Critère à 4 sans aucun défaut vu (rien de pointé, constat « propres ») : le 4 vient d'une photo pas assez nette pour
// promettre un 5 (Poussifeu du 28/11 : « Bords 4/5 · Propres, aucun éclat visible », sans la raison). On l'écrit.
const CTR_NET4 = 'Propres, photo pas assez nette pour un 5';
const ctrPropre4 = (j, s, k) => { if (s !== 4 || !j || (Array.isArray(j.zones) && j.zones.some(z => z && z.critere === k))) return false;
  const t = String(((j.courts || {}).fr || {})[k] || j[k] || '').toLowerCase();
  return /propre|aucun|rien/.test(t) && !/vérifier|blanchi|éclat|usure|usé|point|rayure|rayé|marque|légère|léger|encoche|pli|tache|abîm|arrondi|effiloch|frott|trace/.test(t.replace(/aucun[e]? éclat/g, '')); };
const ctrPoids = (j, k) => (ctrDefaut(j, k) ? 2 : 0) + (Array.isArray((j || {}).zones) && j.zones.some(z => z && z.critere === k) ? 1 : 0);
/* Gros plans des défauts repérés par l'IA (« zones »), les mêmes à l'écran et sur l'image partagée : 2 au plus par critère
   (Coins, Bords, Surface), d'abord ceux de la face qui donne le texte de la ligne, puis dans l'ordre de l'IA, recto d'abord.
   Avant (28/11/2026) : les 6 premiers, recto d'abord ; sur le Gengar, le seul coin repéré (le 7e) ne se voyait nulle part.
   fs : [{ face, j, n }], n étant rendu avec chaque gros plan ; txtFace : la face qui donne le texte de chaque ligne. */
function ctrZonesChoix(fs, txtFace, max) { // max : 2 gros plans par ligne sur l'image partagée, 4 à l'écran (15/12/2026)
  const all = [];
  fs.forEach(({ face, j, n }) => (j && j.visible !== false && Array.isArray(j.zones) ? j.zones : []).forEach(z => {
    const x = +(z || {}).x, y = +(z || {}).y;
    if (z && ['coins', 'bords', 'surface'].includes(z.critere) && x >= 0 && x <= 100 && y >= 0 && y <= 100) all.push({ k: z.critere, face, n, x, y, taille: z.taille, type: z.type, large: !!z.large, cas: !!z.cas, quoi: z.quoi, o: all.length });
  }));
  // Seulement les défauts de la face qui donne le texte de la ligne : sinon la vignette montre autre chose que le texte
  // (Poussifeu du 28/11 : « rayure dans le ciel » au recto, vignette sur un coin du verso).
  return ['coins', 'bords', 'surface'].flatMap(k => all.filter(z => z.k === k && (!txtFace[k] || z.face === txtFace[k])).slice(0, max || 2)).sort((a, b) => a.o - b.o);
}
/* Défauts repérés en plus de ceux qui ont leur gros plan dans la ligne (30/11/2026, Tyranocif 8n4zd : carte très abîmée,
   coins et bords du recto repérés mais jamais écrits, la ligne ne reprenant que le texte du verso). La ligne dit alors
   « + N autres défauts » ; la liste complète, une phrase par défaut, est dans « Vérifier les défauts ». */
function ctrAutres(fs, k, vus) {
  let n = 0; fs.forEach(({ j }) => (j && j.visible !== false && Array.isArray(j.zones) ? j.zones : []).forEach(z => { if (z && z.critere === k && isFinite(+z.x) && isFinite(+z.y)) n++; }));
  return Math.max(0, n - vus);
}
function ctrLimite(js) {
  let p = null; js.forEach(j => { const c = j && j.plafond; if (c && CTR_LIM[c.k] && c.cap < 10 && (!p || c.cap < p.cap)) p = c; });
  if (p) return CTR_LIM[p.k];
  let w = null; js.forEach(j => ['coins', 'bords', 'surface'].forEach(k => { const s = Math.round(+((j && j.notes) || {})[k]); if (s >= 1 && s <= 5 && (!w || s < w.s)) w = { s, k }; }));
  return w ? CTR_LIM[w.k + '_niveau'] : 'limitée par l’état';
}
/* Réponses de l'analyse complète, recto puis verso : { j, face, img }. Une face lue compte même si ses contours ne sont pas
   validés (l'analyse lit aussi l'autre face quand elle a sa photo). L'écran, l'image partagée et le lien court partent de
   cette même liste : sinon l'image disait « une seule face vue, PSA 8 » et le lien « PSA 9 au mieux » (Gengar, 28/11/2026). */
/* raw : la réponse de l'analyse telle quelle. Sinon, avec les corrections du propriétaire (defauts.js, 29/11/2026) :
   l'écran, l'image partagée et le lien court montrent alors la note corrigée ET la note de l'appli (ctrNote().corr). */
function ctrIaFaces(raw) {
  const imgOf = side => side === CTR.side ? CTR.img : (CTR.faces[side] || {}).img, cor = !raw && window.CallItDefauts;
  return ['recto', 'verso'].map(face => { const img = imgOf(face), r = img && ((CTR.iaAll || {})[img] || (CTR.ia && CTR.ia.img === img ? CTR.ia : null)); return r && r.j && r.j.visible !== false ? { j: cor ? CallItDefauts.corrige(r.j, img, face) : r.j, face, img } : null; }).filter(Boolean);
}
function ctrNote(raw) {
  const rr = agFace('recto'), rv = agFace('verso'), G = ctrGrades(rr, rv), main = [rr, rv].find(r => r && !r.courbe);
  const fx = ctrIaFaces(raw), ias = fx.map(x => x.j);
  const crit = k => { let best = null; fx.forEach(({ j, face }) => { const s = Math.round(+(j.notes || {})[k]), d = ctrPoids(j, k), cor = !!(j.corr && j.corr[k]); if (s >= 1 && s <= 5 && (!best || s < best.s || s === best.s && d > best.d)) best = { s, d, face, cor, txt: !cor && ctrPropre4(j, s, k) ? F(CTR_NET4) : String(((j.courts || {})[UI] || {})[k] || j[k] || '').trim() }; }); return best; };
  const rows = [];
  if (main) { const w = Math.max(main.lr, 100 - main.lr, main.tb, 100 - main.tb), cs = ctrScore(w);
    const wDir = Math.max(main.lr, 100 - main.lr) >= Math.max(main.tb, 100 - main.tb) ? 'lr' : 'tb';
    const ap = [rr, rv].find(r => r && r.approx); // face repérée courbée : la mesure reste, mais elle est dite approximative
    rows.push(['ctr', 'Centrage', ap ? null : cs, ap ? 'Approximatif' : CTR_SCORE_WORD[cs], (cs === 5 ? F('Centré au recto et au verso') : F(wDir === 'lr' ? 'Décalé en largeur au {0} ({1})' : 'Décalé en hauteur au {0} ({1})', F(main === rr ? 'recto' : 'verso'), `${main[wDir]}/${100 - main[wDir]}`)) + (ap ? '. ' + F(ap === rr ? 'Recto courbé : centrage approximatif' : 'Verso courbé : centrage approximatif') + '. ' + ctrCourbeTxt(ap.approx) : ''), ap ? 'v' : 'm', ap ? ctrCourbeMini(ap.img, ap.L) : '']); }
  else if (rr || rv) rows.push(['ctr', 'Centrage', null, 'Non compté', F('Carte courbée : centrage approximatif'), 'v']); // centrage ignoré (carte courbée)
  ['coins', 'bords', 'surface'].forEach(k => { const r = crit(k), lab = { coins: 'Coins', bords: 'Bords', surface: 'Surface' }[k];
    rows.push(r ? [k, lab, r.s, F(k === 'surface' ? ['', 'Très marquée', 'Marquée', 'Rayée', 'Belle', 'Parfaite'][r.s] : CTR_CRIT_WORD[r.s]), r.s === 5 && !r.cor ? F('Rien de détecté, à vérifier sous d’autres angles') : r.txt, r.cor ? 'c' : 'e'] : [k, lab, null, 'À vérifier', '', 'v']); });
  // Écriture ou encre sur une face (mention MK) : 2 notes de moins pour la carte entière, donc aussi sur l'autre face (20/12/2026)
  const mkC = ias.some(j => j.mk === true);
  const psas = ias.map(j => Array.isArray(j.psa) && mkC && j.mk !== true ? j.psa.map(v => Math.max(1, +v - 2)) : j.psa).filter(p => Array.isArray(p) && p.length === 2 && p.every(v => v >= 1 && v <= 10));
  const bl = G.bl === 'oui' && G.psa >= 10 && ias.length > 0 && ['coins', 'bords', 'surface'].every(k => (crit(k) || {}).s === 5);
  let lo = G.psa, hi = G.psa, by = 'seul';
  if (psas.length) { hi = Math.min(G.psa, ...psas.map(p => Math.max(+p[0], +p[1]))); lo = Math.min(hi, ...psas.map(p => Math.min(+p[0], +p[1]))); by = Math.min(...psas.map(p => Math.max(+p[0], +p[1]))) <= G.psa ? 'etat' : 'ctr'; }
  // Une seule face montrée : PSA 8 au plus (l'autre face peut cacher un pli, une tache ou un coin abîmé)
  const une = !(rr && rv) && ias.length < 2; if (une && hi > CTR_UNE_FACE) { hi = CTR_UNE_FACE; lo = Math.min(lo, hi); by = 'face'; }
  // Zooms sur les défauts repérés par l'IA (« zones »), choisis comme sur l'image partagée (ctrZonesChoix)
  const txtFace = Object.fromEntries(['coins', 'bords', 'surface'].map(k => [k, (crit(k) || {}).face]));
  const zooms = ctrZonesChoix(fx.map((x, n) => ({ face: x.face, j: x.j, n })), txtFace, 4).map(z => ({ k: z.k, img: fx[z.n].img, x: z.x, y: z.y, t: Math.max(5, Math.min(20, +z.taille || 6)), type: z.type, large: z.large, cas: z.cas, face: z.face, q: z.quoi && typeof z.quoi === 'object' ? String(z.quoi[UI] || z.quoi.fr || '').replace(/^./, c => c.toUpperCase()) : '' }));
  rows.forEach(r => { if (r[2] == null) return; const n = ctrAutres(fx, r[0], zooms.filter(z => z.k === r[0]).length); if (n) r[4] = `${r[4]} · ${F(n > 1 ? '+{0} autres' : '+1 autre', n)}`; });
  const etat = ctrEtat(ias), cond = etat ? etat.code : undefined;
  // Corrigée par le propriétaire : la note de l'appli (sans les corrections) reste donnée à côté, partout
  let corr = null;
  if (!raw && ias.some(j => j.corr)) { const A = ctrNote(true), R = window.CallItDefauts ? CallItDefauts.resume(fx.map(x => x.img)) : {}; corr = { hi: A.hi, lo: A.lo, cond: A.cond, ...R };
    // Confirmer n'est pas corriger (revue du 23/12/2026 : « Tout confirmer » suffisait à écrire « Corrigée par le propriétaire »
    // sur l'image et le lien, pour une note inchangée) : vraie correction = un défaut retiré, ajouté, déplacé, ou une note qui bouge
    corr.reel = !!(R.retires || R.ajoutes || R.deplaces || A.hi !== hi || A.lo !== lo); }
  return { rows, lo, hi, by, bl: bl && !une, une, cond, etat, zooms, lim: ctrLimite(ias), corr };
}
/* Leurs grilles en bref, d'après les pages officielles (relevé du 27/11/2026, à revoir tous les 3 mois avec les tarifs).
   Les notes au-dessus du Gem Mint 10 (Pristine, Black Label, 10+, Perfect) ne sont jamais promises par CallIt!. */
const CTR_GRIDS = [
  ['PSA', 'De 1 à 10, avec des demi-points sauf 9,5. Le 10 Gem Mint est le maximum.', 'https://www.psacard.com/gradingstandards'],
  ['BGS', 'De 1 à 10 avec demi-points et 4 sous-notes. Au-dessus du 9,5 Gem Mint : 10 Pristine, puis 10 Black Label (10 partout).', 'https://beckett.com/grading#scale'],
  ['CGC', 'De 1 à 10. Après le 9,5 Mint+ : 10 Gem Mint, puis 10 Pristine.', 'https://www.cgccards.com/card-grading/grading-scale/'],
  ['TAG', 'Un score sur 1 000 ramené de 1 à 10, sans 9,5. Au-dessus du 9 : 10 Gem Mint, puis 10 Pristine.', 'https://taggrading.com/pages/scale'],
  ['PCA', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : 10+.', 'https://pcagrade.com/en/ressources'],
  ['CCC', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : 10 Pristine (étiquette or), puis 10 Black Label.', 'https://cccgrading.com/en/grading-scale'],
  ['Collect Aura', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : Perfect 10 (10 dans les 4 sous-notes).', 'https://collectaura.com/en/pages/grading-scale'],
  ['GRAAD', 'De 1 à 10 avec demi-points. Le 10 Gem Mint est le maximum.', 'https://graad.eu/en/information/scale-votes-standard/']];
// Petit schéma de carte : montre où placer le trait choisi (bleu = bord de la carte, vert = cadre de l'illustration)
// Choix du trait : interrupteur Bord / Cadre, puis le côté avec la croix de 4 boutons autour d'une mini-carte
const CTR_SIDE = { l: [0, 1], r: [3, 2], t: [4, 5], b: [7, 6] }; // [bord, cadre]
const ctrSideOf = i => Object.keys(CTR_SIDE).find(k => CTR_SIDE[k].includes(i));
function ctrCross(sel) {
  const cadre = sel % 4 === 1 || sel % 4 === 2, sd = ctrSideOf(sel);
  const b = (k, ar, lab) => `<button class="btn ctr-x-${k}${sd === k ? ' on' : ''}" data-act="ctrside2" data-v="${k}" aria-label="${F(lab)}">${ar}</button>`;
  return `<div class="face ctr-kind" role="group">${[['0', 'Bord'], ['1', 'Cadre']].map(([v, l]) => `<button data-act="ctrkind" data-v="${v}" aria-pressed="${(v === '1') === cadre}">${F(l)}</button>`).join('')}</div>
  <div class="ctr-cross">${b('t', '↑', 'Haut')}${b('l', '←', 'Gauche')}<div class="ctr-mini${cadre ? ' cadre' : ''}"><i></i></div>${b('r', '→', 'Droite')}${b('b', '↓', 'Bas')}</div>`;
}
// Type de carte (recto) : la mesure se fait toujours entre le bord et le cadre imprimé ; seul le repère change
const CTR_TYPES = [['cls', 'Bordure'], ['holo', 'Holo'], ['full', 'Sans bordure'], ['ecard', 'e-Card / cristal']];
const CTR_TYPE_TIP = { ecard: 'Cartes de l’époque e-Card (Expedition, Aquapolis, Skyridge, cristal et leurs rééditions) : la gauche et le bas sont plus larges. On compare donc le haut à la droite, et la gauche au bas.', holo: 'Bordure holo ou dorée : place les traits verts sur le cadre de l’illustration et du texte, pas sur les reflets.', full: 'Sans bordure : les gradeurs jugent à l’œil. Place les traits verts sur la barre du nom et le bas du texte, le résultat reste une indication.' };
function ctrType() {
  if (CTR.side !== 'recto') return '';
  return `<div class="stack" style="gap:6px"><div class="small" style="font-weight:600">${F('Type de carte')}</div><div class="chips ctr-types" role="group" aria-label="${F('Type de carte')}">${CTR_TYPES.map(([k, l]) => `<button class="chip${CTR.type === k ? ' on' : ''}" data-act="ctrtype" data-v="${k}" aria-pressed="${CTR.type === k}">${F(l)}</button>`).join('')}</div>${CTR_TYPE_TIP[CTR.type] ? `<div class="small">${F(CTR_TYPE_TIP[CTR.type])}</div>` : ''}</div>`;
}
// Recto + verso : la note de centrage est la plus basse des deux faces
/* Réglage fin d'un trait : la loupe (on glisse le doigt dedans) entre deux grandes flèches (appui long = ça avance tout seul),
   puis « Trait suivant ». Une fois les contours validés, les traits sont bloqués : « Modifier les contours » les débloque. */
const CTR_ORDER = [0, 3, 4, 7, 1, 2, 5, 6]; // les 4 bords, puis les 4 traits du cadre
const ctrNext = i => CTR_ORDER[(CTR_ORDER.indexOf(i) + 1) % CTR_ORDER.length];
function ctrTools(okd) {
  if (okd) return `<div class="ctr-tools small" style="text-align:center">${F('Contours validés : les traits sont bloqués. Touche « Modifier les contours » pour les bouger.')}</div>`;
  const v = CTR.sel < 4;
  const arrow = d => `<button class="btn ctr-arrow" data-act="ctrnudge" data-v="${d}" aria-label="${F(v ? (d < 0 ? 'Vers la gauche' : 'Vers la droite') : (d < 0 ? 'Vers le haut' : 'Vers le bas'))}"><b>${v ? (d < 0 ? '←' : '→') : (d < 0 ? '↑' : '↓')}</b><small>${F(v ? (d < 0 ? 'gauche' : 'droite') : (d < 0 ? 'haut' : 'bas'))}</small></button>`;
  return `<div class="ctr-tools stack" style="gap:10px"><div class="ctr-pick"><div class="ctr-pick-mid">${ctrCross(CTR.sel)}<b style="font-size:var(--t-m)">${F(CTR_NAMES[CTR.sel])}</b></div></div>
  <div class="ctr-fine">${arrow(-1)}<div class="ctr-loupe" id="ctrloupe" aria-hidden="true"><i></i><span class="ctr-hint">${F('Glisse ici pour ajuster')}</span></div>${arrow(1)}</div>
  <div class="small" style="text-align:center">${F('Garde le doigt sur une flèche pour aller plus vite. Tu peux aussi faire glisser le trait sur la photo.')}</div>
  <button class="btn small" data-act="ctrnext" style="align-self:center">${F('Trait suivant : {0}', F(CTR_NAMES[ctrNext(CTR.sel)]))} →</button></div>`;
}
const ctrNudge = d => {
  if (!CTR.L) return; const i = CTR.sel;
  CTR.L[i] = Math.max(0, Math.min(100, CTR.L[i] + d * 0.05));
  const el = document.querySelector(`#ctrwrap [data-i="${i}"]`); if (el) el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
};
let ctrHold = null, ctrHoldClick = false;
/* Au doigt (30/11/2026, retour d'un testeur : « dès que je défilais, les traits rouges et bleus bougeaient ») :
   un doigt qui passe sur une flèche pour faire défiler la page ne bouge plus le trait. Le pas part au lâcher (appui court)
   ou après 0,4 s d'appui immobile ; si la page défile, le navigateur annule le geste et rien ne bouge. */
let ctrTouchNudge = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-act="ctrnudge"]'); if (!b || !CTR.L) return;
  e.preventDefault(); const d = +b.dataset.v; let n = 0;
  const touch = e.pointerType === 'touch';
  if (!touch) ctrNudge(d);
  ctrTouchNudge = touch ? { id: e.pointerId, d, rep: false } : null;
  ctrHoldClick = true; clearTimeout(ctrHold);
  ctrHold = setTimeout(function rep() { if (ctrTouchNudge) ctrTouchNudge.rep = true; n++; ctrNudge(n > 25 ? d * 4 : d); ctrHold = setTimeout(rep, 55); }, 400);
});
const ctrHoldEnd = e => {
  const t = ctrTouchNudge; ctrTouchNudge = null;
  if (t && e.type === 'pointerup' && e.pointerId === t.id && !t.rep) ctrNudge(t.d);
  if (ctrHold) { clearTimeout(ctrHold); ctrHold = null; ctrSoft(); }
};
document.addEventListener('pointerup', ctrHoldEnd); document.addEventListener('pointercancel', ctrHoldEnd);
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.ctr-arrow')) e.preventDefault(); });

/* Verdict PSA, Beckett (BGS) et CGC. Seuils officiels relevés le 27/11/2026 :
   - PSA : PSA_CTR plus haut.
   - Beckett (beckett.com/grading, « Grading Scale », relu le 24/12/2026 sur leur nouveau site), sous-note centrage : 10 = 50/50 au recto,
     55/45 au verso ; 9,5 = 55/45, 60/40 ; 9 = 55/45, 70/30 ; 8 = 60/40, 80/20 ; 7 = 65/35, 90/10 ; 6 = 70/30, 95/5…
     Black Label = 10 dans les 4 sous-notes.
   - CGC (cgccards.uk) : Pristine 10 = 50/50 ; Gem Mint 10 = 55/45 au recto, 75/25 au verso ; 9 = 60/40, 90/10.
   Une photo se mesure à 1 point près : « 50/50 » accepte 51/49. À 52/48, on dit « limite », jamais « oui ». */
/* TAG (taggrading.com/pages/scale, lu le 17/12/2026) : le verso n'a pas le même seuil pour les cartes à jouer (TCG) et le sport.
   Gem Mint 10 = 55/45 au recto, 65/35 au verso TCG (70/30 sport) ; 9 = 60/40, 75/25 (90/10) ; 8,5 = 62,5/37,5, 85/15 (95/5).
   Pristine 10 (51/49 au recto, 52/48 au verso TCG) demande aussi des coins, bords et surface parfaits : pas affiché. */
const TAG_CTR = [[10, 55, 65, 70], [9, 60, 75, 90], [8.5, 62.5, 85, 95]]; // [note, recto, verso TCG, verso sport]
// [note, recto, verso] : les deux sens du recto doivent tenir dans le même chiffre. Un demi-point est à mi-chemin de ses deux voisins
const BGS_CTR = [[10, 50, 55], [9.5, 55, 60], [9, 55, 70], [8.5, 57.5, 75], [8, 60, 80], [7.5, 62.5, 85], [7, 65, 90], [6.5, 67.5, 92.5], [6, 70, 95], [5.5, 72.5, 95], [5, 75, 95],
  [4.5, 77.5, 100], [4, 80, 100], [3.5, 82.5, 100], [3, 85, 100], [2.5, 87.5, 100], [2, 90, 100], [1, 100, 100]];
// Sous-note centrage Beckett : f = pire sens du recto, v = pire sens du verso (null : pas mesuré)
const bgsCentrage = (f, v) => (BGS_CTR.find(([, a, b]) => (f == null || f <= a + (a === 50 ? 1 : 0)) && (v == null || v <= b)) || [1])[0];
const CTR_TOL = 1;
function ctrGrades(rr, rv) {
  /* Carte courbée (05/12, Jérémie : « une carte courbée ne peut pas être PSA 10, mais elle peut en avoir les mesures du centrage ») :
     les mesures restent, mais aucune note de 10 n'est possible (PSA et CGC 9 au mieux, BGS 9,5, pas de Black Label ni de Pristine). */
  const courbe = [rr, rv].some(r => r && (r.approx || r.courbe)) || ['recto', 'verso'].some(f => { const im = CTR.faces && CTR.faces[f] && CTR.faces[f].img; return im && (ctrCourbeDe(im) || ctrCourbeIgn(im)); }) || !!(CTR.img && (ctrCourbeDe(CTR.img) || ctrCourbeIgn(CTR.img)));
  // Carte courbée, centrage « ignoré » par la personne : cette face ne limite plus la note (elle reste affichée comme non comptée)
  if (rr && rr.courbe) rr = null; if (rv && rv.courbe) rv = null;
  const G = ctrGrades0(rr, rv);
  if (courbe) { G.courbe = true; G.psa = Math.min(G.psa, 9); if (G.cgc) G.cgc = Math.min(G.cgc, 9); if (G.tag) G.tag = Math.min(G.tag, 9); if (G.bgs) G.bgs = Math.min(G.bgs, 9.5); if (G.bl) G.bl = 'courbe'; G.pr = null; }
  return G;
}
function ctrGrades0(rr, rv) {
  const dims = r => { const a = Math.max(r.lr, 100 - r.lr), b = Math.max(r.tb, 100 - r.tb); return [Math.min(a, b), Math.max(a, b)]; };
  const f = rr && dims(rr), bw = rv ? dims(rv)[1] : null;
  const G = { psa: Math.min(rr ? rr.psa : 10, rv ? rv.psa : 10), bgs: null, bl: null, cgc: null, tag: null, pr: null, fw: f ? `${f[1]}/${100 - f[1]}` : '', bw: bw ? `${bw}/${100 - bw}` : '' };
  if (!f) return G;
  const bg = bgsCentrage(f[1], bw); G.bgs = bg >= 8 ? bg : 0;
  G.bl = f[1] > 50 + CTR_TOL + 1 ? 'front' : bw != null && bw > 55 + 2 ? 'back' : f[1] <= 50 + CTR_TOL && (bw == null || bw <= 55) ? 'oui' : 'limite';
  G.cgc = f[1] <= 55 && (bw == null || bw <= 75) ? 10 : f[1] <= 60 && (bw == null || bw <= 90) ? 9 : 0;
  const sport = typeof CTR.key === 'string' && CTR.key.startsWith('sport:'), tg = TAG_CTR.find(([, a, t, sp]) => f[1] <= a && (bw == null || bw <= (sport ? sp : t)));
  G.tag = tg ? tg[0] : 0;
  G.pr = G.cgc === 10 ? (f[1] <= 50 + CTR_TOL ? 'oui' : f[1] <= 50 + CTR_TOL + 1 ? 'limite' : null) : null;
  return G;
}
function ctrVerdict() {
  let rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return '';
  const crb = [rr, rv].filter(r => r && r.courbe).length, crbTxt = `<div class="row small" style="gap:8px;flex-wrap:wrap;align-items:center"><span class="chip" style="pointer-events:none">≈ ${F('Carte courbée : non compté')}</span><button class="linkbtn small" data-act="ctrcourbecompte">${F('Le compter')}</button></div>`;
  if (crb && !(rr && !rr.courbe) && !(rv && !rv.courbe)) return crbTxt;
  if (rr && rr.courbe) rr = null; if (rv && rv.courbe) rv = null;
  const G = ctrGrades(rr, rv), n = x => x.toLocaleString(LOCALE), b = (x, ok) => `<b class="${ok ? 'gain' : ''}">${x}</b>`, mid = `<b class="ctr-mid">${F('limite')}</b>`;
  const head = rr && rv ? F('Recto et verso') : rr ? F('Recto seulement') : F('Verso seulement');
  const sub = t => t ? `<span></span><span class="small">${t}</span>` : '';
  const bl = G.bl === 'oui' ? F('Black Label possible côté centrage : 50/50 au recto.') : G.bl === 'limite' ? F('Black Label : {0}. Il faut 50/50 au recto dans les deux sens, ici {1}.', mid, G.fw) : G.bl === 'front' ? F('Pas de Black Label : il faut 50/50 au recto, ici {0}.', G.fw) : G.bl === 'back' ? F('Pas de Black Label : il faut 55/45 au verso, ici {0}.', G.bw) : G.bl === 'courbe' ? F('Carte courbée : pas de 10 possible, même avec ce centrage.') : '';
  const pr = G.pr === 'oui' ? F('Pristine 10 possible : 50/50 au recto.') : G.pr === 'limite' ? F('Pristine 10 : {0}, il faut 50/50.', mid) : '';
  const noFront = F('Mesure le recto pour la note.');
  return `${crb ? crbTxt : ''}<div class="ctr-verdict"><div class="small" style="grid-column:1/-1">${head}</div>
  <b>PSA</b><span>${F('{0} au mieux', `<b class="${G.psa >= 9 ? 'gain' : G.psa <= 7 ? 'loss' : ''}">${G.psa}</b>`)}</span>
  <b>BGS</b><span>${G.bgs == null ? noFront : G.bgs ? F('sous-note centrage {0}', b(n(G.bgs), G.bgs >= 9.5)) : F('sous-note centrage : moins de 8')}</span>${sub(bl)}
  <b>CGC</b><span>${G.cgc == null ? noFront : G.cgc === 10 ? F('{0} Gem Mint au mieux', b('10', true)) : G.cgc === 9 ? F('{0} au mieux', b('9', true)) : F('moins de 9')}</span>${sub(pr)}
  <b>TAG</b><span>${G.tag == null ? noFront : G.tag === 10 ? F('{0} Gem Mint au mieux', b('10', true)) : G.tag ? F('{0} au mieux', b(n(G.tag), G.tag >= 9)) : F('moins de {0}', n(8.5))}</span>
  ${(() => { const c = CTR.key && BYKEY.get(CTR.key), q = ctrCote(c); return q ? `<b>${F('Cote')}</b><span><b>${ownMoney(q.u)}</b> ${F(q.estim ? 'estimation, non gradée' : 'non gradée')} <span class="small">(${ownMoney(q.lo)} – ${ownMoney(q.hi)})</span></span>` : ''; })()}
  ${CTR.type === 'full' && rr ? `<div class="small" style="grid-column:1/-1">${F('Carte sans bordure : simple indication, les gradeurs jugent à l’œil.')}</div>` : ''}</div>`;
}

/* Centrage gardé avec la carte de ma collection : à chaque « Valider les contours », la mesure va sur l'exemplaire
   (celui qu'on a rouvert, sinon le plus récent de cette carte). Les photos redressées et leurs traits sont gardés sur
   l'appareil (base locale « callit-centrages », clé = identifiant de l'exemplaire) pour revoir ou modifier le centrage.
   La photo du recto devient aussi la photo de l'exemplaire s'il n'en a pas. */
const CTRDB = { db: null };
const ctrDb = () => CTRDB.db || (CTRDB.db = new Promise((ok, ko) => {
  if (typeof indexedDB === 'undefined') return ko(new Error('idb'));
  const r = indexedDB.open('callit-centrages', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('c');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('blocked'));
}));
const ctrDbDo = (mode, fn) => ctrDb().then(db => new Promise((ok, ko) => { const t = db.transaction('c', mode), st = t.objectStore('c'), r = fn(st); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ko(t.error); }));
const ctrDbGet = id => ctrDbDo('readonly', st => st.get(id));
const ctrDbPut = (id, v) => ctrDbDo('readwrite', st => st.put(v, id));
const ctrDbDel = id => ctrDbDo('readwrite', st => st.delete(id));
/* L'exemplaire qui reçoit la mesure : celui qu'on a ajouté ou rouvert pendant ce scan, sinon le plus récent de cette carte
   qui n'a PAS encore de centrage. Un exemplaire déjà mesuré n'est jamais remplacé sans le demander (revue du 23/12/2026 :
   mesurer le double d'un ami remplaçait le centrage, les photos et l'analyse de sa propre carte). force : « Remplacer ». */
function ctrExemplaire(c, vide) {
  if (!c) return null;
  const moi = CTR.itemId && collection.find(x => x.id === CTR.itemId && x.key === c.key); if (moi) return moi;
  const tous = [...collection].reverse().filter(x => x.key === c.key);
  return vide ? tous.find(x => !x.ctr) || null : tous[0] || null;
}
function ctrGarde() {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c) return;
  const it = ctrExemplaire(c, true); if (!it) return;
  CTR.itemId = it.id;
  const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return;
  const G = ctrGrades(rr, rv);
  it.ctr = { r: rr ? [rr.lr, rr.tb] : null, v: rv ? [rv.lr, rv.tb] : null, e: rr && rr.ecard ? 1 : 0, psa: G.psa, d: new Date().toISOString().slice(0, 10), traits: it.ctr && it.ctr.traits === false ? false : true };
  saveCol();
  const face = k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k]; return f && f.img && f.L && CTR.okd.has(f.img) ? { img: f.img, L: f.L.slice() } : null; };
  // L'analyse complète de chaque face part aussi avec l'exemplaire (17/12/2026 : Jérémie l'a perdue en revenant en arrière),
  // pour la revoir et la partager depuis sa collection (« Voir l'analyse »). Seulement une vraie réponse, telle quelle.
  const lue = k => { const f = face(k), r = f && (CTR.iaAll || {})[f.img]; if (!r || !r.j || r.err || r.j.visible === false) return null; const { img, ...reste } = r; return reste; };
  const ia = { recto: lue('recto'), verso: lue('verso') };
  const rec = { type: CTR.type, recto: face('recto'), verso: face('verso'), ...(ia.recto || ia.verso ? { ia } : {}) };
  ctrDbPut(it.id, rec).then(() => { if (/^#\/carte\//.test(location.hash)) render(); }).catch(() => {});
  if (rec.recto) colExtra('photoCarte', it.id, rec.recto.img, [rec.recto.L[0], rec.recto.L[3], rec.recto.L[4], rec.recto.L[7]]);
  if (!CTR.gardeVu) { CTR.gardeVu = true; toast(F('Centrage enregistré avec ta carte')); }
}
// Rouvrir le centrage gardé d'un exemplaire, contours validés : « Ajuster le centrage » permet de le modifier
async function ctrOuvrir(id, voir) {
  const it = collection.find(x => x.id === id); if (!it) return;
  let rec = null; try { rec = await ctrDbGet(id); } catch (e) {}
  if (!rec || !rec.recto && !rec.verso) { toast(F('Photos du centrage introuvables sur cet appareil')); return; }
  ctrRepart(); CTR.scan = false; CTR.mode = ''; CTR.key = it.key; CTR.itemId = id; CTR.gardeVu = true; if (rec.type) CTR.type = rec.type;
  const first = rec.recto ? 'recto' : 'verso', other = first === 'recto' ? 'verso' : 'recto';
  CTR.side = first; CTR.img = rec[first].img; CTR.L = rec[first].L.slice(); CTR.okd.add(CTR.img);
  if (rec[other]) { CTR.faces[other] = { img: rec[other].img, L: rec[other].L.slice() }; CTR.okd.add(rec[other].img); }
  // Analyse gardée avec l'exemplaire : « Voir l'analyse » ouvre son résultat, tel qu'il était
  const ia = voir && rec.ia; CTR.iaAll = CTR.iaAll || {};
  if (ia) for (const k of [first, other]) { const r = ia[k], f = rec[k]; if (!r || !f) continue; CTR.iaAll[f.img] = { img: f.img, ...r }; if (k === first) CTR.ia = { img: f.img, ...r }; else CTR.faces[k].ia = { img: f.img, ...r }; }
  if (ia) { CTR.mode = 'analyser'; location.hash = '#/analyse?carte=' + encodeURIComponent(it.key); return; }
  location.hash = '#/centrage?carte=' + encodeURIComponent(it.key);
}
// Photo du centrage avec ses traits (bleus : bords de la carte, verts : cadre de l'illustration), traits masquables
function ctrVue(img, L, traits) {
  const v = x => [`<line x1="${x}" y1="0" x2="${x}" y2="100"`], h = y => [`<line x1="0" y1="${y}" x2="100" y2="${y}"`];
  const ln = (a, col) => a.map(t => `${t} stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('');
  const svg = traits ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ln([...v(L[0]), ...v(L[3]), ...h(L[4]), ...h(L[7])], '#3b82f6')}${ln([...v(L[1]), ...v(L[2]), ...h(L[5]), ...h(L[6])], '#22c55e')}</svg>` : '';
  return `<div class="ctr-vue"><img src="${img}" alt="">${svg}</div>`;
}
async function ctrVueRemplir(box, it) {
  let rec = null; try { rec = await ctrDbGet(it.id); } catch (e) {}
  if (!rec || !box.isConnected) return;
  const on = !(it.ctr && it.ctr.traits === false);
  box.innerHTML = `<div class="ctr-vues">${['recto', 'verso'].filter(k => rec[k]).map(k => `<figure>${ctrVue(rec[k].img, rec[k].L, on)}<figcaption class="small">${esc(F(k === 'recto' ? 'Recto' : 'Verso'))}</figcaption></figure>`).join('')}</div>
  <div class="row ctr-vue-act"><label class="small"><input type="checkbox" data-ctrtraits="${esc(it.id)}" ${on ? 'checked' : ''}> ${esc(F('Afficher les traits'))}</label>${rec.ia ? `<button type="button" class="btn small" data-ctrouvrir="${esc(it.id)}" data-voir="1">${esc(F('Voir l’analyse'))}</button>` : ''}<button type="button" class="btn small" data-ctrouvrir="${esc(it.id)}">${esc(F('Modifier le centrage'))}</button></div>`;
}
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !el.dataset.ctrtraits) return;
  const it = collection.find(x => x.id === el.dataset.ctrtraits); if (!it || !it.ctr) return;
  it.ctr.traits = el.checked; saveCol();
  const box = el.closest('.ctr-garde-vue'); if (box) ctrVueRemplir(box, it);
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ctrouvrir]'); if (!b) return;
  e.preventDefault(); const d = b.closest('dialog'); if (d) d.close('cancel'); ctrOuvrir(b.dataset.ctrouvrir, !!b.dataset.voir);
});
// Le centrage gardé sur un exemplaire, en une ligne (fiche de l'exemplaire, « Dans ma collection »)
function ctrLigne(it) {
  const m = it && it.ctr; if (!m || (!m.r && !m.v)) return '';
  const p = a => a ? `${a[0]}/${100 - a[0]} · ${a[1]}/${100 - a[1]}` : '';
  return [m.r ? F('recto {0}', p(m.r)) : '', m.v ? F('verso {0}', p(m.v)) : '', m.psa ? F('PSA {0} au mieux', m.psa) : ''].filter(Boolean).join(' · ');
}

/* Ton exemplaire (sur l'écran du centrage) : 1re édition et langue, pour l'image de partage et la cote.
   1re édition : Cardmarket ne sépare pas son prix, même repère prudent que le Mode Live (×2,5), toujours dit « estimation ».
   Langue : même règle que la collection (ownLangK). */
const CTR_FIRST_K = 2.5;
function ctrEx(c, drapeaux) { // drapeaux : seulement au Scanner (22/12/2026), « Analyser la carte » garde EN, FR…
  if (!c || !PKM) return '';
  const ch = (k, v, on, lab) => `<button class="chip${on ? ' on' : ''}" data-act="ctrex" data-k="${k}" data-v="${v}" aria-pressed="${on}">${lab}</button>`;
  const ed = c.f & 2 ? ch('first', '0', !CTR.first, F('Illimitée')) + ch('first', '1', !!CTR.first, F('1re édition')) : '';
  const lus = CTR.langVue && CTR.langVue.key === c.key && !c.langs.includes(CTR.langVue.l) ? [...c.langs, CTR.langVue.l] : c.langs; // langue lue sur la carte, absente de la base
  const lg = lus.length > 1 ? lus.map(l => { const n = esc((LANG[l] || {}).name ? tr(LANG[l].name) : l.toUpperCase()); // drapeaux seuls, comme la fenêtre Partager (Jérémie, 22/12/2026)
    return drapeaux && langFlag(l) ? `<button class="chip ex-lg" data-act="ctrex" data-k="lang" data-v="${l}" aria-pressed="${CTR.lang === l}" aria-label="${n}" title="${n}">${langFlag(l)}</button>` : ch('lang', l, CTR.lang === l, esc((LANG[l] || {}).short || l.toUpperCase())); }).join('') : '';
  if (!ed && !lg) return '';
  const vu = ed && CTR.first && CTR.ed1Vu === c.key ? `<div class="small">${F('Tampon « Edition 1 » repéré sur ta photo, à gauche sous l’illustration : vérifie qu’il est bien là.')}</div>` : '';
  return `<div class="stack" style="gap:6px"><div class="small" style="font-weight:600">${F('Ton exemplaire')}</div>${ed ? `<div class="chips wrap">${ed}</div>${vu}` : ''}${lg ? `<div class="chips wrap${drapeaux ? ' ex-lgs' : ''}" role="group" aria-label="${esc(tr('Langue'))}">${lg}</div>` : ''}</div>`;
}
// Cote CallIt! de l'exemplaire non gradé (devise de l'utilisateur, arrondie comme une cote) : { u, estim } ou null
function ctrCote(c) {
  const q = c && PKM ? quote(c) : null; if (!q) return null;
  const lk = ownLangK(c, CTR.lang), fk = CTR.first && (c.f & 2) ? CTR_FIRST_K : 1;
  const k = lk * fk; // fourchette : la vente suivante y tombe 3 fois sur 4 (coteDe)
  return { u: roundP(toUser(q.v * k)), lo: roundP(toUser(q.lo * k)), hi: roundP(toUser(q.hi * k)), estim: lk !== 1 || fk !== 1 || q.conf === 0 };
}

/* Partager ma mesure : UNE image (recto + verso + mesures + verdict PSA/BGS/CGC) signée « Scanné avec CallIt! », car un
   commentaire Facebook n'accepte qu'une photo. La langue de l'image se choisit à part (groupes étrangers). */
const SHARE_LANGS = ['fr', 'en', 'it', 'es', 'de'], SHARE_DICT = {};
async function shareDict(l) {
  if (l === 'fr') return {};
  if (!SHARE_DICT[l]) { try { const r = await fetch('i18n/' + l + '.json'); SHARE_DICT[l] = r.ok ? await r.json() : {}; } catch (e) { return {}; } }
  return SHARE_DICT[l];
}
/* Lien court de l'analyse (callitcards.com/zu42g), valable 7 jours : une page avec l'image, le résumé et l'invitation à analyser
   sa carte (cloudflare/analyse.js). Un lien par mesure, gardé tant que les traits ne bougent pas. Sans réseau : pas de lien.
   Depuis le 29/11/2026 : le propriétaire peut demander l'avis des visiteurs (sans compte) ; il les suit avec un compte gratuit (onglet « Analyse publique », lien-avis.js, écran ctrAvisVisiteurs). */
const SHARE_API = /^https:\/\/(www\.)?callitcards\.com$|^http:\/\/localhost(:\d+)?$|\.workers\.dev$/.test(location.origin) ? '' : 'https://callitcards.com';
async function ctrLink(rr, rv, lang) {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, G = ctrGrades(rr, rv), nl = CTR.lang || lang;
  const d = { lang, carte: c ? c.key : '', nom: c ? cardName(c, nl) : sc ? sc.name || '' : '', info: c ? [c.set.name[nl] || setName(c.set), numLabel(c)].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '',
    recto: rr ? { lr: rr.lr, tb: rr.tb } : null, verso: rv ? { lr: rv.lr, tb: rv.tb } : null, psa: G.psa, bgs: G.bgs, cgc: G.cgc, tag: G.tag };
  // Coins, bords et surface lus : la note « au mieux » du lien est celle de l'analyse complète, pas celle du seul centrage
  const N = ctrNote(); if (N.by !== 'seul' && N.hi < G.psa) { d.psa = N.hi; d.bgs = 0; d.cgc = 0; d.tag = 0; }
  // Corrigée par le propriétaire : la page du lien le dit, avec la note de l'appli (defauts.js)
  if (N.corr && N.corr.reel) d.appli = Math.min(G.psa, N.corr.hi);
  if (N.corr && window.CallItDefauts && CallItDefauts.liste) d.corr = CallItDefauts.liste(ctrIaFaces(true));
  d.pub = S.avisPub !== false;
  // Parrainage (30/11/2026) : le code du membre est gardé avec l'analyse sur le serveur, plus dans le lien (?p=…),
  // pour que le lien partagé soit exactement celui écrit sur l'image
  const pc = window.CallItCredits && CallItCredits.code ? CallItCredits.code() : ''; if (pc) d.p = pc;
  const k = JSON.stringify([d.nom, d.info, d.recto, d.verso, d.psa, d.appli, d.corr, d.pub, pc]);
  // Un lien par mesure, retrouvé quand on y revient (avis coché, décoché, recoché : pas un lien de plus à chaque fois)
  const L = CTR.liens = CTR.liens || new Map(), vif = l => l && (l.garde || l.exp > Date.now() + 3600e3);
  if (vif(L.get(k))) return CTR.link = L.get(k);
  const o = ctrOrigGardes().find(x => x.k === k && vif(x) && x.code && x.cle && x.url);
  if (o) { CTR.link = { k, code: o.code, cle: o.cle, url: o.url, exp: o.exp, garde: !!o.garde, sent: '', pub: d.pub, orig: true }; L.set(k, CTR.link); return CTR.link; }
  const jeton = await jetonCompte(); if (jeton) d.jeton = jeton;
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetch(SHARE_API + '/api/analyse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d), signal: ac.signal });
    const j = r.ok ? await r.json() : null;
    if (!j || !j.code) return null;
    CTR.link = { k, ...j, sent: '', pub: d.pub }; L.set(k, CTR.link);
    if (d.pub || j.garde) lienGarder({ code: j.code, cle: j.cle, url: j.url, exp: j.exp, garde: !!j.garde, pub: d.pub, nom: d.nom, carte: d.carte, img: ctrCleImg(CTR.img), faces: ctrLienFaces() });
    if (j.garde) MESA = null; // « Mes analyses » se relira
    return CTR.link;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
// Photos recto et verso recadrées sur les bords de la carte, pour la carte 3D de la page du lien (une fois par lien)
function ctrLinkFaces(link) {
  if (!link || link.faces) return; link.faces = true;
  const rate = () => { link.faces = false; }; // un envoi manqué : la prochaine ouverture de « Partager » renvoie les faces
  ['recto', 'verso'].forEach(k => {
    const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (!f.img || !f.L || !CTR.okd.has(f.img)) return;
    const i = new Image(); i.onload = () => {
      const L = f.L, nw = i.naturalWidth, nh = i.naturalHeight, x = L[0] / 100 * nw, y = L[4] / 100 * nh, w = (L[3] - L[0]) / 100 * nw, h = (L[7] - L[4]) / 100 * nh;
      const cv = document.createElement('canvas'); cv.width = 630; cv.height = 880; cv.getContext('2d').drawImage(i, x, y, w, h, 0, 0, 630, 880);
      cv.toBlob(async b => { if (b && await ctrPhotoSure(b) && !(await ctrEnvoi(`${SHARE_API}/api/analyse/${link.code}/${k}?cle=${encodeURIComponent(link.cle)}`, b))) rate(); }, 'image/jpeg', .85);
    }; i.src = f.img;
  });
}
/* « Montrer la photo originale » (23/12/2026, demande de Jérémie) : la photo entière, avant recadrage, sur la page du lien.
   On y voit aussi ce qu'il y a autour de la carte : jamais envoyée sans que la personne coche la case, et effacée du serveur
   dès qu'elle la décoche (sur tous les liens où elle a été envoyée). Photo d'un vendeur eBay : jamais proposée. */
function ctrOriginales() {
  if (!window.CallItRedresse || !CallItRedresse.origine || (window.CallItAnnonce && CallItAnnonce.actif())) return {};
  const o = {}; ['recto', 'verso'].forEach(k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}, s = f.img && f.L && CTR.okd.has(f.img) && CallItRedresse.origine(f.img); if (s) o[k] = s; }); return o;
}
/* Les liens qui ont reçu les photos sont gardés sur l'appareil (revue du 23/12/2026) : avant, la liste vivait le temps de la
   page, et une fois l'appli fermée plus rien ne permettait de retirer la photo d'un lien. Même mesure repartagée plus tard :
   on reprend le lien qui montre déjà la photo (ctrLink), la case s'ouvre cochée. */
const ctrOrigSur = new Map(); let ctrOrigFile = Promise.resolve(), ctrOrigLu = false; // envois et effacements l'un après l'autre
const ctrOrigGardes = () => load('origLiens', []).filter(lienVivant);
function ctrOrigListe() { if (!ctrOrigLu) { ctrOrigLu = true; ctrOrigGardes().forEach(l => { if (!ctrOrigSur.has(l.code)) ctrOrigSur.set(l.code, l); }); } return ctrOrigSur; }
const ctrOrigNoter = () => save('origLiens', [...ctrOrigListe().values()].filter(lienVivant).slice(-50).map(l => ({ code: l.code, cle: l.cle, url: l.url, exp: l.exp, garde: !!l.garde, k: l.k || '' })));
const ctrOrigUrl = (l, q) => `${SHARE_API}/api/analyse/${l.code}/${q}?cle=${encodeURIComponent(l.cle)}`;
function ctrOrigEnvoyer(link, photos) {
  link.orig = true;
  return ctrOrigFile = ctrOrigFile.then(async () => {
    if (!link.orig || ctrOrigListe().has(link.code)) return true;
    ctrOrigSur.set(link.code, link); ctrOrigNoter(); let ok = true;
    for (const [k, src] of Object.entries(photos)) {
      const b = await new Promise(fin => { const i = new Image(); i.onerror = () => fin(null); i.onload = () => {
        const r = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(i.naturalWidth * r); cv.height = Math.round(i.naturalHeight * r);
        cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); cv.toBlob(fin, 'image/jpeg', .82); }; i.src = src; }); // redessinée : ni lieu ni date de la photo
      if (!link.orig) break;
      ok = !!b && await ctrPhotoSure(b) && await ctrEnvoi(ctrOrigUrl(link, 'origine-' + k), b) && ok;
    }
    return ok;
  });
}
// seul : un code de lien, pour ne retirer la photo que de celui-là (« Mes analyses ») ; sans rien, de tous les liens
function ctrOrigRetirer(seul) {
  const vise = l => !seul || l.code === seul;
  ctrOrigListe().forEach(l => { if (vise(l)) l.orig = false; });
  (CTR.liens || new Map()).forEach(l => { if (vise(l)) l.orig = false; });
  return ctrOrigFile = ctrOrigFile.then(async () => {
    let ok = true;
    for (const l of [...ctrOrigSur.values()].filter(vise)) { if (await fetch(ctrOrigUrl(l, 'origine'), { method: 'DELETE' }).then(r => r.ok || r.status === 404).catch(() => false)) ctrOrigSur.delete(l.code); else { ok = false; l.orig = true; } }
    ctrOrigNoter();
    return ok;
  });
}
/* Compte et liens du propriétaire (29/11/2026). Jeton du compte connecté, pour que le serveur sache à qui est le lien. */
async function jetonCompte() {
  const c = await supa().catch(() => null); if (!c || !me) return '';
  try { const { data } = await c.auth.getSession(); return data.session ? data.session.access_token : ''; } catch (e) { return ''; }
}
// Empreinte courte d'une photo (pour retrouver le lien d'une analyse sans garder la photo)
const ctrCleImg = img => { if (typeof img !== 'string' || !img) return ''; let h = 2166136261 >>> 0; const n = img.length, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return n.toString(36) + '-' + h.toString(36); };
function ctrLienFaces() {
  const o = {}; ['recto', 'verso'].forEach(k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img && f.L) o[k] = { k: ctrCleImg(f.img), L: f.L.slice() }; }); return o;
}
const lienVivant = x => x && (x.garde || x.exp > Date.now()); // gardé dans le compte : pas de date de fin
function lienGarder(o) { const l = load('liensAvis', []).filter(x => x.code !== o.code && lienVivant(x)); l.unshift(o); save('liensAvis', l.slice(0, 50)); }
// Le lien avec avis des visiteurs de l'analyse affichée (une des deux faces correspond)
function lienPour() {
  const ks = ['recto', 'verso'].map(k => ctrCleImg(k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img)).filter(Boolean);
  return load('liensAvis', []).find(x => lienVivant(x) && x.pub !== false && Object.values(x.faces || {}).some(f => ks.includes(f.k))) || null;
}
const AV_TYPES = { rayure: 'Rayure', pli: 'Pli', tache: 'Tache', coin_blanchi: 'Coin blanchi', coin_arrondi: 'Coin émoussé', bord_blanchi: 'Bord blanchi', eclat: 'Éclat au bord', autre: 'Autre' };
const AV_PART = { rayure: 'Surface', pli: 'Surface', tache: 'Surface', coin_blanchi: 'Coins', coin_arrondi: 'Coins', bord_blanchi: 'Bords', eclat: 'Bords', autre: '' };
// Propriétaire : la clé du lien (cet appareil) ou, depuis « Mes analyses » sur un autre appareil, le jeton du compte
async function avisFetch(l, quoi, o = {}) {
  const h = { ...(o.headers || {}) }; if (!l.cle) { const j = await jetonCompte(); if (j) h.authorization = 'Bearer ' + j; }
  return fetch(`${SHARE_API}/api/analyse/${l.code}/${quoi}${l.cle ? '?cle=' + encodeURIComponent(l.cle) : ''}`, { cache: 'no-store', ...o, headers: h });
}
async function avisLire(l) {
  const r = await avisFetch(l, 'avis');
  if (!r.ok) throw new Error(r.status); return r.json();
}
// Bouton « Avis des visiteurs (n nouveaux) » sous l'Analyse : le nombre se lit une fois par minute au plus
function ctrAvisBtn() {
  const l = lienPour(); if (!l) return '';
  const c = CTR.avisN && CTR.avisN.code === l.code ? CTR.avisN : null;
  if (!c || Date.now() - c.t > 60e3) { CTR.avisN = { code: l.code, t: Date.now(), n: c ? c.n : null }; avisLire(l).then(r => { CTR.avisN = { code: l.code, t: Date.now(), n: r.personnes || 0 }; if ((c ? c.n : null) !== CTR.avisN.n) render(); }).catch(() => {}); }
  const n = CTR.avisN.n, nv = n != null ? Math.max(0, n - (l.vu || 0)) : 0;
  return `<button class="btn" data-act="ctravisv">${F('Avis des visiteurs')}${n != null ? ` <span class="ctr-avn${nv ? ' on' : ''}">${nv ? F('{0} nouveaux', nv) : n}</span>` : ''}</button>`;
}
/* Écran « Avis des visiteurs » du propriétaire : sa note de l'appli et celle des visiteurs côte à côte (jamais mélangées),
   chaque défaut avec le nombre de personnes, « Ajouter » vers son analyse (comme une correction à lui), « Masquer un avis »,
   le doute sur l'authenticité (lui seul le voit) et l'onglet public masqué après 3 signalements. */
function ctrAvisVisiteurs(l = lienPour()) {
  if (!l) return;
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  let R = null, err = false;
  // Ouvert depuis « Mes analyses » : la note gardée avec le lien, pas celle de l'analyse affichée en ce moment
  const N = l.psa != null ? { hi: l.appli != null ? l.appli : l.psa, lo: l.appli != null ? l.appli : l.psa } : ctrNote();
  const draw = () => {
    const D = R ? R.defauts || [] : [], ajoutes = new Set(l.ajoutes || []);
    const row = (x, i) => `<div class="ctr-avr${x.retenu ? '' : ' off'}"><span class="ctr-avnum${x.retenu ? '' : ' k'}">${i + 1}</span><div style="flex:1;min-width:0"><b>${esc(x.t === 'autre' && x.a ? x.a : F(AV_TYPES[x.t] || x.t))}</b><div class="small">${[AV_PART[x.t] ? F(AV_PART[x.t]) : '', F(x.f === 'verso' ? 'Verso' : 'Recto'), x.retenu ? F('{0} personnes', x.oui) : F('{0} personne, pas encore compté', x.oui)].filter(Boolean).join(' · ')}${x.non ? ` · ✕ ${x.non}` : ''}</div></div>
      ${ajoutes.has(x.id) ? `<span class="small">${F('Ajouté')}</span>` : x.retenu ? `<button type="button" class="btn small" data-av="ajouter" data-id="${x.id}">${F('Ajouter')}</button>` : ''}<button type="button" class="linkbtn small" data-av="masquer" data-par="${x.par}">${F('Masquer')}</button></div>`;
    const cf = R && R.centrage ? ['recto', 'verso'].filter(k => R.centrage[k]).map(k => `${F(k === 'recto' ? 'Recto' : 'Verso')} ${R.centrage[k].lr}/${100 - R.centrage[k].lr} · ${R.centrage[k].tb}/${100 - R.centrage[k].tb} (${F('{0} avis', R.centrage[k].n)})`).join(' · ') : '';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Avis des visiteurs')}</b>
      ${!R ? `<div class="small">${err ? F('Lecture impossible. Vérifie ta connexion.') : F('Chargement…')}</div>` : `
      <div class="ctr-av2"><div><div class="small">${F('Note de l’appli')}</div><b class="ctr-avbig">${N.hi}</b>${N.lo < N.hi ? ` <span class="small">${F('plutôt {0} à {1}', N.lo, N.hi)}</span>` : ''}</div>
      <div><div class="small">${R.personnes ? (R.personnes > 1 ? F('Avis de {0} personnes', R.personnes) : F('Avis d’une personne')) : F('Pas encore d’avis')}</div>${R.note != null ? `<b class="ctr-avbig v">${R.note}</b> <span class="small">${F('au mieux')}</span>` : '<b class="ctr-avbig v">–</b>'}</div></div>
      ${!me ? `<div class="small">${R.defauts && R.defauts.length ? F('{0} défauts signalés', R.defauts.length) : ''}</div><div class="banner ctr-pubc"><div style="flex:1"><b>${F('Crée ton compte gratuit pour suivre les avis')}</b><div class="small">${F('Le détail des défauts, les doutes sur l’authenticité et « Ajouter » à ton analyse.')}</div></div></div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary small" type="button" data-av="compte" data-cm="creer">${F('Créer mon compte gratuit')}</button><button class="linkbtn small" type="button" data-av="compte" data-cm="connecter">${F('Me connecter')}</button></div>` : `
      ${D.length ? `<div class="ctr-avl">${D.map(row).join('')}</div><div class="small">${F('« Ajouter » le met dans ton analyse, avec « Corrigée par toi ». Un défaut compte dès que 2 personnes le voient.')}</div>` : ''}
      ${cf ? `<div class="small">${F('Centrage des visiteurs')} : ${cf}</div>` : ''}
      ${R.doute ? `<div class="banner ctr-avd"><div style="flex:1"><b>${R.doute > 1 ? F('{0} personnes doutent de l’authenticité', R.doute) : F('Une personne doute de l’authenticité')}</b><div class="small">${F('Visible seulement par toi.')}</div></div>${(l.carte || CTR.key) && BYKEY.get(l.carte || CTR.key) ? `<a class="btn small" href="#/carte/${encodeURIComponent(l.carte || CTR.key)}">${F('Vérifier l’authenticité')}</a>` : ''}</div>` : ''}
      ${R.signalements >= 3 ? `<div class="banner"><div style="flex:1"><b>${F('Avis masqués au public')}</b><div class="small">${F('Plusieurs visiteurs ont signalé un abus. Masque les avis méchants puis remets l’onglet en ligne.')}</div></div><button type="button" class="btn small" data-av="remettre">${F('Remettre en ligne')}</button></div>` : ''}`}`}
      <div class="small">${F('Lien')} <b data-noi18n>${esc(l.url.replace('https://', ''))}</b> · ${l.garde ? F('gardé dans ton compte') : F('jusqu’au {0}', new Date(l.exp).toLocaleDateString(UI, { day: 'numeric', month: 'long' }))}</div>
      <div class="btns"><button class="btn" value="cancel">${tr('Fermer')}</button><button class="btn" type="button" data-av="copier">${F('Copier le lien')}</button></div></form>`;
  };
  const charger = () => avisLire(l).then(r => { R = r; err = false; const L = load('liensAvis', []); const o = L.find(x => x.code === l.code); if (o) { o.vu = r.personnes || 0; save('liensAvis', L); } CTR.avisN = { code: l.code, t: Date.now(), n: r.personnes || 0 }; const V = avisVus(); V[l.code] = r.personnes || 0; save('avisVus', V); draw(); if (location.hash.startsWith('#/analyses')) render(); }).catch(() => { err = true; draw(); });
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-av]'); if (!b) return; const a = b.dataset.av;
    if (a === 'compte') { save('retourConnexion', location.hash); d.close(); location.hash = '#/reglages?compte=creer'; return; }
    if (a === 'copier') { try { await navigator.clipboard.writeText(l.url); copieFaite(b); if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); } catch (er) { prompt('', l.url); } return; }
    if (a === 'ajouter') {
      const x = (R.defauts || []).find(y => y.id === b.dataset.id), f = x && (l.faces || {})[x.f]; if (!x || !f) return;
      const img = ['recto', 'verso'].map(k => k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img).find(i => ctrCleImg(i) === f.k);
      if (!img || !window.CallItDefauts) { toast(F('Ouvre d’abord cette analyse pour ajouter le défaut.')); return; }
      const L = f.L, px = L[0] + x.x / 100 * (L[3] - L[0]), py = L[4] + x.y / 100 * (L[7] - L[4]);
      if (CallItDefauts.ajouterVisiteur(img, { tag: x.t, x: px, y: py, autre: x.a })) {
        const LL = load('liensAvis', []), o = LL.find(y => y.code === l.code); if (o) { o.ajoutes = [...new Set([...(o.ajoutes || []), x.id])]; save('liensAvis', LL); l.ajoutes = o.ajoutes; }
        toast(F('Ajouté à ton analyse')); draw(); render();
      }
      return;
    }
    if (a === 'masquer' || a === 'remettre') {
      const body = a === 'masquer' ? { par: b.dataset.par } : { signalements: 0 };
      try { const r = await avisFetch(l, 'masquer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw 0; toast(F(a === 'masquer' ? 'Avis masqué' : 'Onglet remis en ligne')); charger(); } catch (er) { toast(F('Envoi impossible, réessaie.')); }
    }
  });
  d.addEventListener('close', () => d.remove());
  draw(); d.showModal(); charger();
}
// L'image de la langue choisie devient l'image du lien ; puis les autres langues, une à la fois en arrière-plan,
// pour que la page du lien montre l'image dans la langue de chaque visiteur.
// Photo douteuse (tri d'image sur l'appareil) : jamais envoyée sur le lien public. Tri indisponible : on laisse faire,
// le signalement des visiteurs masque l'image (cloudflare/analyse.js).
/* Un envoi vers le lien. Le serveur refuse au-delà d'un certain nombre par minute (429) : on attend puis on renvoie, deux fois
   au plus (revue du 23/12/2026 : un refus laissait la page du lien sans carte à retourner ou sans image dans une langue,
   sans rien dire et sans nouvel essai). vif() faux : le lien a été laissé, on n'insiste pas. */
async function ctrEnvoi(url, corps, vif) {
  for (let n = 0; n < 3; n++) {
    if (vif && !vif()) return false;
    const r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: corps }).catch(() => null);
    if (r && r.ok) return true;
    if (!r || r.status !== 429 || n === 2) return false;
    await new Promise(f => setTimeout(f, 22000));
  }
  return false;
}
const ctrPhotoSure = async b => { try { const r = window.CallItControle && await CallItControle.verifier([{ b, r: 'libre' }], { libre: true }); return !(r && r.raison === 'image'); } catch (e) { return true; } };
function ctrLinkImage(link, blob, lang, rr, rv) {
  if (!link) return;
  // Lien laissé (avis décoché : un autre lien le remplace) : ses images des autres langues ne partent plus
  const put = async (b, l, main) => !(await ctrPhotoSure(b)) ? false : ctrEnvoi(`${SHARE_API}/api/analyse/${link.code}/image?cle=${encodeURIComponent(link.cle)}&lang=${l}${main ? '' : '&main=0'}`, b, () => main || !link.laisse);
  if (link.sent !== lang) { link.sent = lang; put(blob, lang, true).then(ok => { if (!ok) link.sent = ''; else (link.langs = link.langs || new Set()).add(lang); }); }
  if (link.tous) return; link.tous = true;
  const img0 = CTR.img;
  (async () => {
    for (const l of SHARE_LANGS) {
      if (CTR.img !== img0 || link.laisse) { link.tous = false; return; } // la carte a changé entre-temps, ou le lien a été laissé : on s'arrête
      if (l === lang || (link.langs && link.langs.has(l))) continue;
      const b = await ctrShareImage(l, rr, rv, link).catch(() => null);
      if (b && await put(b, l, false)) (link.langs = link.langs || new Set()).add(l);
    }
  })();
}
// Petite vignette de sa carte (bords coupés) à côté de « Demander l'avis des visiteurs »
function ctrShareMini(k) {
  const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (!f.img || !f.L) return '';
  const L = f.L, w = L[3] - L[0], h = L[7] - L[4]; if (!(w > 5 && h > 5)) return '';
  const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 132; c.height = 184; c.getContext('2d').drawImage(i, L[0] / 100 * i.naturalWidth, L[4] / 100 * i.naturalHeight, w / 100 * i.naturalWidth, h / 100 * i.naturalHeight, 0, 0, 132, 184);
    const v = document.querySelector('.ctr-sh-mini img'); if (v) v.src = c.toDataURL('image/jpeg', .85); }; i.src = f.img;
  return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
}
function ctrShare() {
  const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return;
  let lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI, blob = null, url = '', tok = 0, link = null;
  const d = document.createElement('dialog'); d.className = 'sheet ctr-share';
  /* Mise en page du 22/12/2026 (Jérémie : « pas folle », la demande d'avis « ressemble à rien ») : l'image en grand, puis un seul bloc
     (le lien et « Copier », l'avis des visiteurs, les Graders), et les deux façons de partager toujours visibles en bas.
     L'écran se dessine une fois ; maj() change seulement ce qui bouge : rien ne saute quand on change de langue ou d'avis. */
  const mini = ctrShareMini(rr ? 'recto' : 'verso'), origs = ctrOriginales();
  d.innerHTML = `<form class="sheet-in ctr-sh" method="dialog">
    <div class="ctr-sh-tete"><b>${tr('Partager')}</b><div class="ctr-sh-lg" role="group" aria-label="${esc(F('Langue de l’image'))}" data-noi18n>${SHARE_LANGS.map(l => `<button type="button" data-shl="${l}" aria-pressed="${l === lang}" aria-label="${UI_LANGS[l]}" title="${UI_LANGS[l]}">${langFlag(l)}</button>`).join('')}</div><button class="ch-fermer" value="cancel" aria-label="${esc(tr('Fermer'))}">✕</button></div>
    <div class="ctr-sh-img"></div>
    <div class="ctr-sh-bloc">
      <div class="ctr-sh-l"><span class="ctr-sh-t"><b data-noi18n data-sh="url"></b><span class="small" data-sh="duree"></span></span><button class="btn small" type="button" data-sl="copier">${F('Copier')}</button></div>
      <label class="ctr-sh-l ctr-sh-avis">${mini ? `<span class="ctr-sh-mini" aria-hidden="true"><img src="${mini}" alt=""><i></i><i></i></span>` : ''}<span class="ctr-sh-t"><b>${F('Demander l’avis des visiteurs')}</b><span class="small">${F('Ils pointent les défauts et votent.')}</span></span><input type="checkbox" class="sw" data-sl="pub"${S.avisPub !== false ? ' checked' : ''}></label>
      ${Object.keys(origs).length ? `<label class="ctr-sh-l ctr-sh-orig"><span class="ctr-sh-t"><b>${F('Montrer la photo originale')}</b><span class="small">${F('Avec tout ce qu’il y a autour de la carte.')}</span></span><input type="checkbox" class="sw" data-sl="orig"></label>` : ''}
      <div class="ctr-sh-l ctr-sh-origx" hidden><span class="small" data-sh="origx"></span><button class="linkbtn small" type="button" data-sl="origx">${F('Retirer')}</button></div>
      <div class="ctr-sh-l ctr-sh-compte"><button class="linkbtn small" type="button" data-sl="compte">${F('Créer un compte pour suivre les avis')}</button></div>
      ${window.CallItSalles ? `<button class="ctr-sh-l ctr-sh-gr" type="button" data-sl="salles"><b>${tr('Soumettre aux Graders')}</b><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>` : ''}
    </div>
    <div class="btns ctr-sh-pied"><button class="btn" type="button" data-sl="lien">${tr('Partager le lien')}</button><button class="btn primary" type="button" data-sl="go">${icon('share', 16)} ${tr('Partager l’image')}</button></div></form>`;
  const el = q => d.querySelector(q);
  // attente : le lien ou l'image se prépare ; sans lien une fois prêt = pas de réseau, on partage l'image seule
  const maj = (attente, garde) => {
    const im = el('.ctr-sh-img'), i = im.querySelector('img:last-of-type');
    if (url && (!i || i.dataset.u !== url)) {
      // La nouvelle image apparaît par-dessus l'ancienne, qui reste entière dessous : rien ne clignote (22/12/2026)
      const n = new Image(); n.alt = ''; n.dataset.u = url; n.src = url; im.querySelectorAll('.ctr-sh-vide').forEach(x => x.remove());
      im.dataset.u = url; n.decode().catch(() => {}).then(() => { if (!im.isConnected || im.dataset.u !== url) return; im.append(n);
        const fin = () => im.querySelectorAll('img').forEach(x => { if (x !== n && n.isConnected && im.dataset.u === n.dataset.u) x.remove(); });
        if (!i || calmMotion() || !n.animate) fin(); else n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }).finished.then(fin, fin); });
    } else if (!url && !i) im.innerHTML = `<div class="ctr-sh-vide small">${tr('Préparation de l’image…')}</div>`;
    d.querySelectorAll('[data-shl]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.shl === lang)));
    el('[data-sh="url"]').textContent = link ? link.url.replace('https://', '') : attente ? 'callitcards.com/…' : F('Pas de lien sans connexion');
    el('[data-sh="duree"]').textContent = !link && !attente ? F('L’image peut quand même être partagée.') : link && link.garde ? F('Gardé dans « Mes analyses »') : F('En ligne 7 jours');
    el('[data-sl="copier"]').disabled = el('[data-sl="lien"]').disabled = !link;
    if (!garde) el('[data-sl="go"]').disabled = !blob;
    el('.ctr-sh-avis').hidden = !link && !attente;
    if (el('.ctr-sh-orig')) el('.ctr-sh-orig').hidden = !link && !attente;
    el('.ctr-sh-compte').hidden = !!me || S.avisPub === false || (!link && !attente);
    // Photo originale restée sur d'autres liens (un partage d'avant, l'appli fermée entre-temps) : on le dit, et on peut la retirer
    const ox = [...ctrOrigListe().values()].filter(l => lienVivant(l) && l.orig !== false && (!link || l.code !== link.code)).length;
    el('.ctr-sh-origx').hidden = !ox; el('[data-sh="origx"]').textContent = ox > 1 ? F('Ta photo originale est aussi sur {0} autres liens.', ox) : F('Ta photo originale est aussi sur un autre lien.');
  };
  // Photo originale : la case part toujours décochée, sauf si ce lien montre déjà la photo
  let origTouche = false;
  const origRate = () => { toast(F('Envoi impossible, réessaie.')); };
  const origMaj = () => { const c = el('[data-sl="orig"]'); if (!c || !link) return; if (!origTouche && link.orig) c.checked = true; if (c.checked) ctrOrigEnvoyer(link, origs).then(ok => { if (!ok) origRate(); }); };
  const pretes = new Map(); // images déjà faites pour ce lien, par langue : revenir à une langue est immédiat
  const make = async () => {
    const t = ++tok, langue = lang; blob = null;
    // Même lien, autre langue : l'image se refait en un instant, les boutons ne passent pas par « indisponible »
    if (!link) { pretes.clear(); maj(true); } else maj(false, true);
    if (!me && hadSession()) await supa().catch(() => null);
    if (t !== tok || !d.open) return;
    if (!link) { const l = await ctrLink(rr, rv, langue); if (t !== tok || !d.open) return; link = l; if (l) l.laisse = false; maj(true); origMaj(); }
    const bl = pretes.get(langue) || await ctrShareImage(langue, rr, rv, link).catch(() => null);
    if (t !== tok || !d.open) return;
    if (!bl) { maj(false); toast(tr('Image illisible ou trop lourde')); return; }
    pretes.set(langue, bl); const avant = url; blob = bl; url = URL.createObjectURL(bl); maj(false); if (avant) setTimeout(() => URL.revokeObjectURL(avant), 1500);
    ctrLinkImage(link, bl, langue, rr, rv); ctrLinkFaces(link);
  };
  d.addEventListener('click', async e => {
    if (e.target === d) { d.close(); return; } // toucher le fond ferme
    const lg = e.target.closest('[data-shl]'); if (lg) { if (lg.dataset.shl !== lang) { lang = lg.dataset.shl; S.shareLang = lang; saveS(); make(); } return; }
    const b = e.target.closest('[data-sl]'); if (!b) return;
    // « Salles » (social.js) : la publication avec recto, verso et note, et la question « À grader ? »
    if (b.dataset.sl === 'compte') { save('retourConnexion', location.hash); d.close(); location.hash = '#/reglages?compte=creer'; return; }
    if (b.dataset.sl === 'pub') { S.avisPub = b.checked; saveS(); if (link) link.laisse = true; link = null; make(); return; }
    if (b.dataset.sl === 'orig') { origTouche = true; if (b.checked) origMaj(); else ctrOrigRetirer(link && link.code).then(ok => { if (!ok) { b.checked = true; origRate(); } }); return; }
    if (b.dataset.sl === 'origx') { b.disabled = true; const moi = link && link.code, autres = [...ctrOrigListe().values()].filter(l => l.code !== moi).map(l => l.code); let ok = true;
      for (const c of autres) ok = await ctrOrigRetirer(c) && ok;
      b.disabled = false; if (d.isConnected) maj(!link && !blob); toast(F(ok ? 'Photo originale retirée' : 'Envoi impossible, réessaie.')); return; }
    if (b.dataset.sl === 'salles') { d.close(); window.CallItSalles.depuisAnalyse(); return; }
    // Le lien seul (beaucoup d'applis gardent l'image et jettent le texte quand on partage les deux) : menu de partage, sinon copié
    // Le même lien que sur l'image : le code d'invitation du membre est rangé avec l'analyse (ctrLink), plus dans l'adresse
    const lienP = link && link.url;
    // 21/12/2026 (Jérémie : « on peut pas avoir le lien déjà écrit et juste le copier avec la petite touche à côté ? »)
    if (b.dataset.sl === 'copier') { if (!link) return; try { await navigator.clipboard.writeText(lienP); copieFaite(b); if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); } catch (er) { prompt('', lienP); } return; }
    if (b.dataset.sl === 'lien') { if (!link) return; try { if (navigator.share) { window.__ciPartage = 'lien'; await navigator.share({ url: lienP }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(lienP); toast(tr('Lien copié')); if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); } catch (er) { prompt('', lienP); } return; }
    if (b.dataset.sl !== 'go' || !blob) return;
    const D = await shareDict(lang), file = new File([blob], 'callit-centrage.jpg', { type: 'image/jpeg' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { window.__ciPartage = 'image'; await navigator.share({ files: [file], text: (D['Mon centrage mesuré avec CallIt!'] || 'Mon centrage mesuré avec CallIt!') + ' · ' + (link ? lienP : 'https://callitcards.com') }); return; }
    } catch (er) { if (er && er.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = url; a.download = 'callit-centrage.jpg'; document.body.appendChild(a); a.click(); a.remove();
    if (window.CallItEtape) CallItEtape('partage/analyse/image-enregistree');
  });
  d.addEventListener('close', () => { tok++; if (url) setTimeout(() => URL.revokeObjectURL(url), 4000); d.remove(); });
  // Retour du navigateur (ou changement d'écran) : la fenêtre ne reste pas par-dessus la page suivante
  const quitte = () => { if (d.open) d.close(); }; addEventListener('hashchange', quitte); d.addEventListener('close', () => removeEventListener('hashchange', quitte), { once: true });
  d.tabIndex = -1; document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true }); make();
}
/* Image de partage = modèle « verdict » validé par Jérémie le 27/11 (v24/v25, apercus/verdict-design/) :
   logo en haut à gauche, carte au centre, lien de l'analyse en haut à droite ; recto et verso en vedette avec les traits ;
   seuils ; 4 critères notés sur 5 (Centrage mesuré ici, Coins, Bords, Surface par la lecture IA si elle a été faite) ;
   bandeau État + Note estimée ; mention « Pré-analyse approximative générée par IA ». */
const CTR_COND_NAME = { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' };
/* État affiché (29/11/2026) : avant, c'était l'état choisi par l'IA, souvent « NM » alors qu'elle notait elle-même un léger
   blanchiment des coins du dos (Noctali Neo Discovery : NM pour nous, LP pour tout le groupe Facebook). L'état ne peut plus
   être meilleur que ce que disent les notes des coins, des bords et de la surface (le pire des deux faces), d'après la grille
   Cardmarket : 5 partout = l'avis de l'IA (MT ou NM) ; des défauts très légers (4) = NM, ou « NM/EX » s'ils sont 3 ou plus ;
   une usure visible (3) = EX, « EX/GD » si elle touche 2 critères ou plus ; abîmé (2) = « GD/LP », LP si plusieurs ; 1 = PL.
   Quand c'est limite, on montre les deux états (k = le meilleur, k2 = le moins bon ; les liens Cardmarket prennent k2).
   Repère : l'EX de Cardmarket correspond en gros au « LP » (Lightly Played) des groupes américains (TCGplayer). */
function ctrEtat(js) {
  const order = Object.keys(CTR_COND_NAME), pire = (...l) => l.filter(Boolean).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
  const ia = pire(...js.map(j => j && j.etat).filter(e => CTR_COND_NAME[e]));
  const sc = []; js.forEach(j => ['coins', 'bords', 'surface'].forEach(k => { const v = Math.round(+((j && j.notes) || {})[k]); if (v >= 1 && v <= 5) sc.push(v); }));
  if (!ia && !sc.length) return null;
  const min = sc.length ? Math.min(...sc) : 5, n = v => sc.filter(x => x === v).length;
  const regle = min >= 5 ? null : min === 4 ? (n(4) >= 3 ? ['NM', 'EX'] : ['NM']) : min === 3 ? (n(3) >= 2 ? ['EX', 'GD'] : ['EX']) : min === 2 ? (n(2) >= 2 ? ['LP'] : ['GD', 'LP']) : ['PL'];
  let k = regle ? regle[0] : ia || 'NM', k2 = regle ? regle[regle.length - 1] : k;
  if (ia && order.indexOf(ia) > order.indexOf(k)) { k = ia; if (order.indexOf(ia) >= order.indexOf(k2)) k2 = ia; }
  if (min >= 5 && ia) k = k2 = ia;
  return { k, k2, code: k === k2 ? k : `${k}/${k2}` };
}
// Nom de l'état dans la langue de l'écran ou de l'image (T : traduction de l'image partagée, F : celle de l'écran)
const ctrEtatNom = (e, lang, T) => e.k === e.k2 ? (lang === 'fr' ? `${CTR_COND_FR[e.k]} (${CTR_COND_NAME[e.k]})` : lang === 'en' ? CTR_COND_NAME[e.k] : `${T(CTR_COND_FR[e.k])} (${CTR_COND_NAME[e.k]})`)
  : (lang === 'en' ? `${CTR_COND_NAME[e.k]} / ${CTR_COND_NAME[e.k2]}` : `${T(CTR_COND_FR[e.k])} / ${T(CTR_COND_FR[e.k2])}`);
const CTR_COND_FR = { MT: 'Neuve', NM: 'Proche du neuf', EX: 'Excellente', GD: 'Bonne', LP: 'Légèrement jouée', PL: 'Jouée', PO: 'Abîmée' };
// Centrage /5 sur le côté le plus décalé du recto (verso si seul) : 5 ≤ 52/48, 4 ≤ 55/45, 3 ≤ 60/40, 2 ≤ 70/30, 1 au-delà
const ctrScore = w => w <= 52 ? 5 : w <= 55 ? 4 : w <= 60 ? 3 : w <= 70 ? 2 : 1;
const CTR_SCORE_WORD = ['', 'Décentré', 'Moyen', 'Bon', 'Très bon', 'Parfait'];
const CTR_CRIT_WORD = ['', 'Très abîmés', 'Abîmés', 'Usés', 'Bons', 'Parfaits'];
async function ctrShareImage(lang, rr, rv, link) {
  const D = await shareDict(lang), T = (k, ...a) => (D[k] || k).replace(/\{(\d)\}/g, (m, i) => a[+i] == null ? '' : a[+i]);
  const faces = [['recto', rr], ['verso', rv]].filter(f => f[1]);
  const src = k => k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {};
  const pics = await Promise.all(faces.map(([k]) => { const f = src(k); return new Promise(ok => { const i = new Image(); i.onload = () => ok({ i, L: f.L, img: f.img }); i.onerror = () => ok(null); i.src = f.img; }); }));
  if (pics.some(x => !x)) return null;
  try { await document.fonts.ready; } catch (e) {}
  const W = 1080, H = 1350, P = 56, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), ink = '#16161a', muted = '#6b6b64', green = '#0a7a44', amber = '#b86e00', brick = '#b4472f', serif = 'Fraunces, Georgia, serif', sans = 'Geist, system-ui, sans-serif';
  const rr2 = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const fit = (t, max) => { t = String(t || ''); if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
  g.fillStyle = '#ebebe8'; g.fillRect(0, 0, W, H);

  // En-tête : logo à gauche, carte au centre, lien à droite
  const ico = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'icons/icon-192.png'; });
  if (ico) { g.save(); g.beginPath(); g.roundRect(P, 51, 44, 44, 10); g.clip(); g.drawImage(ico, P, 51, 44, 44); g.restore(); }
  g.font = `700 40px ${serif}`; g.textAlign = 'left'; g.fillStyle = ink; const lx = P + (ico ? 54 : 0); g.fillText('Call', lx, 88); g.fillStyle = green; g.fillText('It!', lx + g.measureText('Call').width, 88);
  // Centrage seul (aucune face analysée) : le lien n'annonce pas une « Analyse complète » (Jérémie, 21/12/2026)
  const l1 = link ? T(ctrIaFaces().length ? 'Analyse complète' : 'Détail du centrage') : T('Analyse ta carte'), l2 = link ? link.url.replace('https://', '') : 'callitcards.com';
  g.font = `700 20px ${sans}`; const w1 = g.measureText(l1).width; g.font = `600 21px ${sans}`; const w2 = g.measureText(l2).width;
  const bw = Math.max(w1, w2) + 32, bx = W - P - bw, by = 42;
  g.lineWidth = 2; g.strokeStyle = green; rr2(bx, by, bw, 70, 14); g.stroke();
  g.textAlign = 'right'; g.fillStyle = green; g.font = `700 20px ${sans}`; g.fillText(l1, bx + bw - 16, by + 30); g.fillStyle = ink; g.font = `600 21px ${sans}`; g.fillText(l2, bx + bw - 16, by + 57);
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, nl = CTR.lang || lang;
  const nm = c ? cardName(c, nl) : sc ? sc.name || '' : '';
  const info = c ? [c.set.name[nl] || setName(c.set), numLabel(c), CTR.first && (c.f & 2) ? T('1re édition') : '', CTR.lang ? (t => ['fr', 'it', 'es'].includes(lang) ? t.toLowerCase() : t)(T((LANG[CTR.lang] || {}).name || CTR.lang)) : ''].filter(Boolean).join(', ') : sc ? sc.sub || '' : '';
  const cw = 2 * (W / 2 - Math.max(bx > W / 2 ? W - bx : 0, lx + 140) - 16);
  g.textAlign = 'center'; g.fillStyle = ink;
  if (nm) { g.font = `700 38px ${serif}`; g.fillText(fit(nm, cw), W / 2, info ? 82 : 92); }
  if (info) { g.fillStyle = muted; g.font = `500 20px ${sans}`; g.fillText(fit(info, cw), W / 2, nm ? 112 : 92); }
  if (!nm && !info) { g.font = `700 38px ${serif}`; g.fillText(fit(T('Centrage mesuré'), cw), W / 2, 92); }

  // Recto et verso, avec les traits en pointillés et les mesures colorées selon les seuils
  // Derrière les cartes, la nébuleuse de l'Analyse à leurs couleurs (demande de Jérémie, 23/12/2026) ; sans WebGL, le fond uni
  const f0 = pics[0], neb = window.CallItAttente && CallItAttente.nebImage ? await CallItAttente.nebImage(W - 2 * P, 594, f0.img, f0.L) : null;
  if (neb) { g.save(); rr2(P, 130, W - 2 * P, 594, 18); g.clip(); g.drawImage(neb, P, 130); g.restore(); }
  const top = 146, slotW = 396, slotH = 561, gap = 24, x0 = (W - (faces.length * slotW + (faces.length - 1) * gap)) / 2;
  const colOf = (k, w) => k === 'recto' ? (w <= 50 ? 'pill' : w <= 55 ? green : w <= 60 ? amber : brick) : (w <= 55 ? 'pill' : w <= 75 ? green : w <= 90 ? amber : brick);
  const geo = [];
  faces.forEach(([k, r], n) => {
    const { i, L } = pics[n], nw = i.naturalWidth, nh = i.naturalHeight;
    const cx0 = L[0] / 100 * nw, cx1 = L[3] / 100 * nw, cy0 = L[4] / 100 * nh, cy1 = L[7] / 100 * nh, m = (cx1 - cx0) * 0.026;
    const sx0 = Math.max(0, cx0 - m), sx1 = Math.min(nw, cx1 + m), sy0 = Math.max(0, cy0 - m), sy1 = Math.min(nh, cy1 + m);
    const k2 = Math.min(slotW / (sx1 - sx0), slotH / (sy1 - sy0)), dw = (sx1 - sx0) * k2, dh = (sy1 - sy0) * k2;
    const left = x0 + n * (slotW + gap), dx = left + (slotW - dw) / 2, dy = top + (slotH - dh) / 2;
    geo[n] = { i, nw, nh, sx0, sy0, k2, dx, dy, dw, dh };
    g.save(); g.shadowColor = 'rgba(20,20,10,.45)'; g.shadowBlur = 36; g.shadowOffsetY = 18; g.fillStyle = '#ebebe8'; rr2(dx, dy, dw, dh, 12); g.fill(); g.restore();
    g.save(); rr2(dx, dy, dw, dh, 12); g.clip(); g.drawImage(i, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh);
    // Ce qui sort de la carte (fond, doigt, pochette, au-delà des traits bleus) est estompé dans la couleur de l'image
    // (demande de Jérémie, 29/11/2026) : l'œil va sur la carte, et on voit quand même que les bords ont été trouvés.
    { const bx0 = dx + (cx0 - sx0) * k2, bx1 = dx + (cx1 - sx0) * k2, by0 = dy + (cy0 - sy0) * k2, by1 = dy + (cy1 - sy0) * k2, rc = (bx1 - bx0) * 0.045;
      g.save(); g.beginPath(); g.rect(dx, dy, dw, dh); g.roundRect ? g.roundRect(bx0, by0, bx1 - bx0, by1 - by0, rc) : g.rect(bx0, by0, bx1 - bx0, by1 - by0);
      g.fillStyle = neb ? 'rgba(12,11,20,.78)' : 'rgba(235,235,232,.82)'; g.fill('evenodd'); g.restore(); }
    g.lineWidth = 2; g.setLineDash([7, 5]);
    L.forEach((v, j) => {
      g.strokeStyle = [0, 3, 4, 7].includes(j) ? '#6fb0ff' : '#47e08f'; g.beginPath();
      if (j < 4) { const x = dx + (v / 100 * nw - sx0) * k2; g.moveTo(x, dy); g.lineTo(x, dy + dh); } else { const y = dy + (v / 100 * nh - sy0) * k2; g.moveTo(dx, y); g.lineTo(dx + dw, y); }
      g.stroke();
    });
    g.restore();
    // Photo redressée toute seule par l'appli (coins trouvés, redresse.js → CTR.redr) : 4 équerres autour de la photo et une
    // mention verticale sur le côté extérieur (demande de Jérémie, 29/11/2026). Calée à la main : rien n'est écrit.
    if ((CTR.redr || {})[pics[n].img] === 'auto') {
      const e = 9, a = 22; g.save(); g.strokeStyle = neb ? '#6fe0a5' : green; g.lineWidth = 2.5; g.lineCap = 'round';
      [[dx - e, dy - e, 1, 1], [dx + dw + e, dy - e, -1, 1], [dx + dw + e, dy + dh + e, -1, -1], [dx - e, dy + dh + e, 1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x, y + sy * a); g.lineTo(x, y); g.lineTo(x + sx * a, y); g.stroke(); });
      const gauche = n === 0, tx = gauche ? dx - e - 22 : dx + dw + e + 22, t = T('Photo redressée automatiquement');
      g.translate(tx, dy + dh / 2); g.rotate(gauche ? -Math.PI / 2 : Math.PI / 2); g.font = `500 17px ${sans}`; g.fillStyle = neb ? 'rgba(255,255,255,.86)' : muted; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(fit(t, dh - 2 * a - 20), 0, 0); g.restore();
    }
    // « Recto  ↔ 49/51  ↕ 56/44 »
    let x = left + 2; const y = top + slotH + 40; g.textAlign = 'left';
    g.fillStyle = ink; g.font = `700 25px ${serif}`; const lab = T(k === 'recto' ? 'Recto' : 'Verso'); g.fillText(lab, x, y); x += g.measureText(lab).width + 18;
    [['↔', r.lr], ['↕', r.tb]].forEach(([ar, v]) => {
      g.fillStyle = muted; g.font = `600 26px ${sans}`; g.fillText(ar, x, y); x += g.measureText(ar).width + 6;
      const t = `${v}/${100 - v}`, col = colOf(k, Math.max(v, 100 - v)); g.font = `700 23px ${sans}`; const tw = g.measureText(t).width;
      if (col === 'pill') { g.fillStyle = green; rr2(x - 2, y - 24, tw + 16, 32, 8); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x + 6, y); x += tw + 14; }
      else { g.fillStyle = col; g.fillText(t, x, y); x += tw; }
      x += 14;
    });
  });

  // Seuils
  {
    const segs = [[T('Seuils recto :'), muted], ['50/50', 'pill'], [' ' + T('parfait'), ink], ['●', green], ['55/45 PSA 10', ink], ['●', amber], ['60/40 PSA 9', ink], ['●', brick], [T('au-delà'), ink], [T('au verso, 75/25 suffit pour un PSA 10'), muted, 'italic ']];
    let fs = 18; const meas = () => segs.reduce((a, [t, col, st]) => { g.font = `${st || ''}${col === 'pill' ? 700 : 500} ${fs}px ${sans}`; return a + g.measureText(t).width + (col === 'pill' ? 14 : 0) + 12; }, -12);
    while (fs > 13 && meas() > W - 2 * P) fs--;
    let x = (W - meas()) / 2; const y = top + slotH + 80; g.textAlign = 'left';
    segs.forEach(([t, col, st], n) => {
      g.font = `${st || ''}${col === 'pill' ? 700 : 500} ${fs}px ${sans}`; const tw = g.measureText(t).width;
      if (col === 'pill') { g.fillStyle = green; rr2(x, y - fs + 1, tw + 14, fs + 7, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x + 7, y); x += tw + 14; }
      else { g.fillStyle = col; g.fillText(t, x, y); x += tw; }
      x += segs[n + 1] && segs[n + 1][0].startsWith(' ') ? 0 : t === '●' ? 6 : 12;
    });
  }

  // Les 4 critères notés sur 5
  const ias = ctrIaFaces(); // les deux faces lues, même celle qui n'est pas montrée : même note que l'écran et le lien
  const iaOf = f => (ias.find(x => x.img === f.img) || {}).j || null; // avec les corrections du propriétaire, comme l'écran
  const crit = k => { // la face la plus abîmée l'emporte
    let best = null;
    ias.forEach(({ j, face }) => { const s = Math.round(+(j.notes || {})[k]), d = ctrPoids(j, k), cor = !!(j.corr && j.corr[k]); if (s >= 1 && s <= 5 && (!best || s < best.s || s === best.s && d > best.d)) best = { s, d, face, cor, txt: cor && window.CallItDefauts ? CallItDefauts.ligne(j.corr[k], lang, true) : ctrPropre4(j, s, k) ? T(CTR_NET4) : ((j.courts || {})[lang] || {})[k] || (lang === UI ? j[k] || '' : '') }; });
    return best;
  };
  // Défauts repérés par l'IA (« zones ») : choisis comme à l'écran (ctrZonesChoix), numérotés sur les cartes, recto d'abord, puis zoomés dans leur ligne
  const txtFace = Object.fromEntries(['coins', 'bords', 'surface'].map(k => [k, (crit(k) || {}).face]));
  const marks = ctrZonesChoix(pics.map((p, n) => ({ face: faces[n][0], j: iaOf(p), n })), txtFace).map((z, i) => ({ n: i + 1, face: z.n, k: z.k,
    x: z.x / 100 * geo[z.n].nw, y: z.y / 100 * geo[z.n].nh, r: Math.max(4, Math.min(20, +z.taille || 6)) / 100 * geo[z.n].nw }));
  const badge = (x, y, n, rad) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.arc(x, y, rad - 3, 0, 7); g.fillStyle = brick; g.fill(); g.fillStyle = '#fff'; g.font = `700 ${Math.round(rad * 1.05)}px ${sans}`; g.textAlign = 'center'; g.fillText(String(n), x, y + rad * 0.37); };
  marks.forEach(mk => { const o = geo[mk.face], x = Math.min(o.dx + o.dw - 18, Math.max(o.dx + 18, o.dx + (mk.x - o.sx0) * o.k2)), y = Math.min(o.dy + o.dh - 18, Math.max(o.dy + 18, o.dy + (mk.y - o.sy0) * o.k2)); badge(x, y, mk.n, 17); });
  const main = [rr, rv].find(r => r && !r.courbe) || rr || rv, worst = Math.max(main.lr, 100 - main.lr, main.tb, 100 - main.tb), cs = ctrScore(worst), wDir = Math.max(main.lr, 100 - main.lr) >= Math.max(main.tb, 100 - main.tb) ? 'lr' : 'tb';
  const rows = [
    main.courbe ? ['ctr', T('Centrage'), null, T('Non compté'), T('Carte courbée : centrage approximatif')] : [rr, rv].some(r => r && r.approx) ? ['ctr', T('Centrage'), null, T('Approximatif'), T(rr && rr.approx && rv && rv.approx ? 'Carte courbée : centrage approximatif' : rr && rr.approx ? 'Recto courbé : centrage approximatif' : 'Verso courbé : centrage approximatif')] : ['ctr', T('Centrage'), cs, T(CTR_SCORE_WORD[cs]), [rr, rv].some(r => r && r.approx) ? `${T('Carte courbée : centrage approximatif')} (${main[wDir]}/${100 - main[wDir]})` : cs === 5 ? T('Centré au recto et au verso') : T(wDir === 'lr' ? 'Décalé en largeur au {0} ({1})' : 'Décalé en hauteur au {0} ({1})', T(main === rr ? 'recto' : 'verso'), `${main[wDir]}/${100 - main[wDir]}`)],
    ...['coins', 'bords', 'surface'].map(k => { const r = crit(k), lab = T({ coins: 'Coins', bords: 'Bords', surface: 'Surface' }[k]); return r ? [k, lab, r.s, T(k === 'surface' ? ['', 'Très marquée', 'Marquée', 'Rayée', 'Belle', 'Parfaite'][r.s] : CTR_CRIT_WORD[r.s]), r.s === 5 && !r.cor ? T('Rien de détecté, à vérifier sous d’autres angles') : r.txt] : [k, lab, null, T('À vérifier'), T('Pas vu sur cette photo')]; })
  ];
  const sy = top + slotH + 104, rowH = 88, sh = rows.length * rowH + 12;
  g.fillStyle = '#ffffff'; rr2(P, sy, W - 2 * P, sh, 18); g.fill();
  rows.forEach(([k, lab, s, word, txt], n) => {
    const cy = sy + 6 + n * rowH + rowH / 2;
    if (n) { g.fillStyle = '#e6e6e2'; g.fillRect(P + 24, sy + 6 + n * rowH, W - 2 * P - 48, 1); }
    ctrPictoDraw(g, k, P + 24, cy - 15, 30, ink);
    g.textAlign = 'left'; g.fillStyle = ink; g.font = `600 26px ${sans}`; g.fillText(lab, P + 66, cy + 9);
    const sx = P + 24 + 172 + 26;
    // la surface se voit mal en photo : toujours une fourchette (la vraie note peut être un cran plus bas)
    const sTxt = s && k === 'surface' && s > 1 ? `${s - 1}–${s}` : String(s);
    if (s) { g.font = `700 32px ${serif}`; g.fillStyle = s >= 4 ? green : s === 3 ? '#2f6f4f' : brick; g.fillText(sTxt, sx, cy + 11); const w = g.measureText(sTxt).width; g.fillStyle = muted; g.font = `600 20px ${sans}`; g.fillText('/5', sx + w + 2, cy + 11); }
    else { g.font = `700 32px ${serif}`; g.fillStyle = muted; g.fillText('–', sx, cy + 11); }
    const zs = marks.filter(mk => mk.k === k).slice(0, 2), zw = 72;
    zs.forEach((mk, z) => { const o = geo[mk.face], half = Math.max(mk.r, o.nw * 0.05), zx = W - P - 24 - (zs.length - z) * (zw + 10) + 10, zy = cy - zw / 2;
      g.save(); rr2(zx, zy, zw, zw, 10); g.clip(); g.drawImage(o.i, mk.x - half, mk.y - half, half * 2, half * 2, zx, zy, zw, zw); g.restore(); badge(zx + 4, zy + 4, mk.n, 13); }); g.textAlign = 'left';
    const ox = sx + 96 + 14, ow = W - P - 24 - ox - (zs.length ? zs.length * (zw + 10) + 6 : 0);
    // Défauts repérés sans gros plan dans la ligne : « + N autres défauts », toujours lisible même si le constat est coupé
    const nA = k === 'ctr' || !s ? 0 : ctrAutres(ias, k, zs.length), suf = nA ? ' · ' + T(nA > 1 ? '+{0} autres' : '+1 autre', nA) : '';
    g.font = `700 22px ${sans}`; g.fillStyle = s ? ink : muted; g.fillText(fit(word, ow), ox, txt || suf ? cy - 4 : cy + 8);
    if (k === 'ctr' && s === 5 && ![rr, rv].some(r => r && r.approx)) { const ww = g.measureText(word).width + 14, t = T('Digne d’un 10'); g.font = `700 18px ${sans}`; const tw = g.measureText(t).width; g.fillStyle = '#e3f2ea'; rr2(ox + ww, cy - 27, tw + 24, 30, 15); g.fill(); g.fillStyle = green; g.fillText(t, ox + ww + 12, cy - 6); }
    if (txt || suf) { g.font = `500 19px ${sans}`; g.fillStyle = muted; const sw = suf ? g.measureText(suf).width : 0; g.fillText(fit(txt, ow - sw) + suf, ox, cy + 24); }
  });

  // Bandeau : État + Note estimée (une seule taille), ou ce que permet le centrage quand l'état n'a pas été lu
  const G = ctrGrades(rr, rv), etat = ctrEtat(ias.map(x => x.j)), cond = etat && etat.code;
  const psas = ias.map(x => x.j.psa).filter(p => Array.isArray(p) && p.length === 2 && p.every(v => v >= 1 && v <= 10));
  const bl = G.bl === 'oui' && G.psa >= 10 && ias.length && (rr && rv || ias.length > 1) && ['coins', 'bords', 'surface'].every(k => (crit(k) || {}).s === 5);
  let parts;
  if (bl) parts = [[T('Note maximale espérée'), muted, 'k'], ['10', ink, 'b'], [T('Black Label possible chez Beckett (BGS)'), muted, 's']];
  else if (psas.length) {
    let hi = Math.min(G.psa, ...psas.map(p => Math.max(+p[0], +p[1]))), lo = Math.min(hi, ...psas.map(p => Math.min(+p[0], +p[1])));
    const byCond = Math.min(...psas.map(p => Math.max(+p[0], +p[1]))) <= G.psa, une = !(rr && rv) && ias.length < 2 && hi > CTR_UNE_FACE;
    if (une) { hi = CTR_UNE_FACE; lo = Math.min(lo, hi); }
    parts = [[T('Note maximale espérée'), muted, 'k'], [String(hi), ink, 'b'], [lo < hi ? T('plutôt {0} à {1}', lo, hi) + (une ? ', ' + T('une seule face vue') : byCond ? ', ' + T(ctrLimite(ias.map(x => x.j))) : '') : T(une ? 'une seule face vue' : byCond ? ctrLimite(ias.map(x => x.j)) : 'limitée par le centrage'), muted, 's']];
  } else parts = [[T('Centrage compatible'), muted, 'k'], [[`PSA ${G.psa}`, G.bgs ? `BGS ${lang === 'en' ? G.bgs : String(G.bgs).replace('.', ',')}` : '', G.cgc ? `CGC ${G.cgc}` : '', G.tag ? `TAG ${lang === 'en' ? G.tag : String(G.tag).replace('.', ',')}` : ''].filter(Boolean).join(' · '), ink, 'b']];
  if (cond) parts = [[T('État'), muted, 'k'], [cond, ['MT', 'NM'].includes(etat.k2) ? green : ['EX', 'GD'].includes(etat.k2) ? amber : brick, 'b'], [ctrEtatNom(etat, lang, T), muted, 's'], ['|'], ...parts];
  const by2 = sy + sh + 16, bh = 74; g.fillStyle = '#ffffff'; rr2(P, by2, W - 2 * P, bh, 18); g.fill();
  let fs = 26; const fnt = (st) => st === 'b' ? `700 ${fs}px ${serif}` : `500 ${fs}px ${sans}`;
  const meas = () => parts.reduce((a, p) => { if (p[0] === '|') return a + 60; g.font = fnt(p[2]); return a + g.measureText(p[0]).width + 12; }, -12);
  while (fs > 16 && meas() > W - 2 * P - 40) fs--;
  let x = (W - meas()) / 2; const yb = by2 + bh / 2 + fs * 0.36; g.textAlign = 'left';
  parts.forEach(p => { if (p[0] === '|') { g.fillStyle = '#e6e6e2'; g.fillRect(x + 24, by2 + 18, 1, bh - 36); x += 60; return; } g.font = fnt(p[2]); g.fillStyle = p[1]; g.fillText(p[0], x, yb); x += g.measureText(p[0]).width + 12; });

  // Mention du bas
  g.textAlign = 'center'; g.fillStyle = muted; g.font = `500 19px ${sans}`;
  // Corrigée par le propriétaire (defauts.js) : toujours dit, avec la note de l'appli (règle : jamais une correction présentée comme le résultat de l'appli)
  const NC0 = ctrNote().corr, NC = NC0 && NC0.reel ? NC0 : null;
  const fine = [CTR.type === 'full' && rr ? T('Carte sans bordure : simple indication.') : '', !rv ? T('Verso pas mesuré.') : !rr ? T('Recto pas mesuré.') : '', T('Avis sur photo, à 1 ou 2 points près.'), ias.length ? T('Pré-analyse approximative générée par IA.') : ''].filter(Boolean).join(' ');
  const yf = Math.min(H - 30, by2 + bh + (NC ? 72 : 44));
  if (NC) { g.font = `600 20px ${sans}`; g.fillStyle = amber; g.fillText(fit('✎ ' + T('Corrigée par le propriétaire, note de l’appli : {0}', NC.lo < NC.hi ? `${NC.hi} (${T('plutôt {0} à {1}', NC.lo, NC.hi)})` : NC.hi), W - 2 * P), W / 2, yf - 30); g.font = `500 19px ${sans}`; g.fillStyle = muted; }
  g.fillText(fit(fine, W - 2 * P), W / 2, yf);
  return await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9));
}
// Petits pictos noirs devant chaque critère (dessin des maquettes v13 à v25)
function ctrPictoDraw(g, k, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24); g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  const rr = (a, b, w, h, r, dash) => { g.setLineDash(dash || []); g.beginPath(); g.roundRect ? g.roundRect(a, b, w, h, r) : g.rect(a, b, w, h); g.stroke(); g.setLineDash([]); };
  if (k === 'ctr') { rr(5, 2.5, 14, 19, 2); rr(8, 6, 8, 12, 1, [2, 2]); }
  else if (k === 'coins') g.stroke(new Path2D('M4 12V7a3 3 0 0 1 3-3h5M20 12v5a3 3 0 0 1-3 3h-5'));
  else if (k === 'bords') { g.globalAlpha = .35; rr(5, 2.5, 14, 19, 2); g.globalAlpha = 1; g.lineWidth = 3; g.stroke(new Path2D('M5 6v12')); }
  else g.stroke(new Path2D('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z'));
  g.restore();
}
function ctrBoth() {
  const other = CTR.side === 'recto' ? 'verso' : 'recto', o = CTR.faces[other], ro = o && o.L && CTR.okd.has(o.img) && ctrResult(o.L, other), rc = ctrResult();
  if (!ro || ro.bad) return `<button class="btn" data-act="ctrside" data-v="${other}" style="align-self:center">${F(other === 'verso' ? 'Mesurer le verso' : 'Mesurer le recto')}</button>`;
  return '';
}
/* « À grader ? » : après les contours validés. Le centrage donne la note la plus haute possible ; on la met en face
   de la cote de la carte et du coût d'une note. Les prix des cartes notées et la population viendront plus tard :
   en attendant, liens vers les ventes terminées sur eBay et le rapport de population de PSA. */
/* Où faire grader : sociétés conseillées selon le pays (dossier, « Où faire grader, selon son pays » ; maquette Gradation).
   tiers : [prix d'une carte, valeur déclarée maximale ou null], dans la devise cur, TTC, sans l'envoi. Au-delà du dernier
   plafond, le prix n'a pas été relevé : l'appli renvoie au site. days : délai moyen annoncé ; d : le même en jours ouvrés, pour le tri
   (null : pas relevé). info : faits utiles seulement, sans avis ni comparaison (les sociétés sont des partenaires possibles).
   Relevé du 25/11/2026 sur les sites des sociétés (et guides récents pour PSA Europe, PCA et AP Grading).
   À revoir tous les trois mois. Aucun lien partenaire : si une société devient partenaire, le signaler ici (partner: true). */
const GRADE_CO = {
  psa: { cc: 'DE', name: 'PSA', where: 'Francfort, Allemagne', url: 'https://www.psacard.com/en-DE/services/tradingcardgrading', cur: 'EUR', tiers: [[49.99, 900], [69.99, 1300], [199, 2200], [349, 4500], [599, 9000]], days: '80 à 90 jours ouvrés', d: 85, info: 'Prix selon la valeur de la carte, retour facturé en plus' },
  cgc: { cc: 'DE', name: 'CGC Cards', where: 'Munich, Allemagne', url: 'https://www.cgccards.com/', cur: 'EUR', tiers: [[22.61, 1000], [61.88, 3000], [113.05, 10000], [321.3, 100000]], days: '50 jours ouvrés', d: 50, info: 'Prix selon la valeur de la carte, retour à partir de 33 €, adhésion annuelle' },
  beckett: { cc: 'DE', name: 'Beckett (BGS)', where: 'Lage, Allemagne', url: 'https://beckett.com/eu', cur: 'EUR', tiers: [[22.95, null]], days: '75 jours ouvrés ou plus', d: 75, info: 'Sous-notes incluses' },
  aura: { cc: 'FR', name: 'Collect Aura', where: 'près de Paris, France', url: 'https://www.collectaura.com/pages/pricing-turnaround', cur: 'EUR', tiers: [[9.9, null]], days: '40 jours ouvrés', d: 40, info: 'Même prix pour toutes les cartes' },
  pca: { cc: 'FR', name: 'PCA', where: 'Paris, France', url: 'https://pcagrade.com/fr/prices', cur: 'EUR', tiers: [[12.9, 249]], days: '6 mois', d: 130 },
  ccc: { cc: 'FR', name: 'CCC', where: 'près de Paris, France', url: 'https://www.cccgrading.com/en/prices', cur: 'EUR', tiers: [[25, 50], [28, 100], [32, 500], [36, null]], days: '10 jours ouvrés', d: 10, info: 'Prix selon la valeur de la carte' },
  graad: { cc: 'IT', name: 'GRAAD', where: 'Milan, Italie', url: 'https://graad.eu/en/services-and-prices/graad-standard/', cur: 'EUR', tiers: [[24.4, 200]], days: '15 jours ouvrés', d: 15 },
  ap: { cc: 'DE', name: 'AP Grading', where: 'Schüttorf, Allemagne', url: 'https://www.apgrading.net/', cur: 'EUR', tiers: [[19.9, null]], days: '20 jours ouvrés', d: 20, info: 'Même prix pour toutes les cartes' },
  aog: { cc: 'DE', name: 'AOG', where: 'près de Nuremberg, Allemagne', url: 'https://ao-grading.com/', cur: 'EUR', tiers: [[23.9, 100], [26.9, 250], [36.9, 500]], days: '40 jours ouvrés', d: 40, info: 'Sous-notes incluses, prix selon la valeur de la carte' },
  cgcuk: { cc: 'GB', name: 'CGC Cards', where: 'Londres, Royaume-Uni', url: 'https://www.cgccards.uk/submit/services-fees/cgc', cur: 'GBP', tiers: [[19, 800], [54, 2500], [96, 8000], [288, 80000]], days: '50 jours ouvrés', d: 50, info: 'Prix selon la valeur de la carte' },
  ace: { cc: 'GB', name: 'ACE Grading', where: 'Banbury, Royaume-Uni', url: 'https://acegrading.com/', cur: 'GBP', tiers: [[25, null]], days: '5 jours ouvrés', d: 5, info: 'Formules à 12 £ et 15 £ pour les lots de 10 cartes' },
  psaus: { cc: 'US', name: 'PSA', where: 'États-Unis', url: 'https://www.psacard.com/services', cur: 'USD', tiers: [[59.99, 1000], [79.99, 1500], [199, 2500], [349, 5000], [599, 10000]], days: '90 à 100 jours ouvrés', d: 95, info: 'Prix selon la valeur de la carte' },
  cgcus: { cc: 'US', name: 'CGC Cards', where: 'États-Unis', url: 'https://cgccards.com/fees', cur: 'USD', tiers: [[17, 1000], [45, 3000], [85, 10000]], days: '20 jours ouvrés ou plus', d: 20, info: 'Prix selon la valeur de la carte' },
  beckettus: { cc: 'US', name: 'Beckett (BGS)', where: 'Texas, États-Unis', url: 'https://www.beckett.com/grading', cur: 'USD', tiers: [], days: 'délai sur le site', d: null, info: 'Sous-notes incluses' }
};
// Sociétés du pays d'abord, puis les références PSA, CGC et Beckett (dans tous les pays). Sans société locale : la liste GRADE_EU.
const GRADE_EU = ['psa', 'cgc', 'beckett', 'ap'];
const GRADE_FR = ['aura', 'pca', 'ccc', 'psa', 'cgc', 'beckett'], GRADE_DE = ['ap', 'aog', 'psa', 'cgc', 'beckett'], GRADE_US = ['psaus', 'cgcus', 'beckettus'];
const GRADE_BY_COUNTRY = { FR: GRADE_FR, MC: GRADE_FR, BE: GRADE_FR, LU: GRADE_FR, IT: ['graad', 'psa', 'cgc', 'beckett', 'ap'], DE: GRADE_DE, AT: GRADE_DE,
  GB: ['ace', 'cgcuk', 'beckettus'], US: GRADE_US, CA: GRADE_US, JP: GRADE_US, AU: GRADE_US };
// Pays sans société sur place : celles de l'Union européenne (ou des États-Unis) restent proposées, avec un rappel sur la douane
const GRADE_ABROAD = new Set(['CH', 'NO', 'IS', 'CA', 'JP', 'AU']);
const GRADE_SHIP = 12; // € : envoi aller et retour d'une carte en suivi, au moins
// Union européenne (et Monaco, dans son territoire douanier) : pas de douane entre ces pays
const GRADE_EU_CC = new Set(['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MC', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK']);
const gradeCustoms = g => g.cc !== S.country && !(GRADE_EU_CC.has(g.cc) && GRADE_EU_CC.has(S.country));
// Formule la moins chère qui accepte une carte de cette valeur (valeur inconnue : la première). null : prix non relevé.
function gradeTier(g, val) {
  const r = g.cur === 'EUR' ? 1 : rate(g.cur); if (!r) return null;
  const t = val == null ? g.tiers[0] : g.tiers.find(([, cap]) => cap == null || val * r <= cap);
  return t ? t[0] / r : null;
}
// Prix d'une note dans la devise de l'utilisateur, au centime près : 9,90 €, 39,99 €, 32 € (un tarif ne s'arrondit pas comme une cote)
function gradeTxt(v) {
  const cur = rate(userCur()) ? userCur() : 'EUR', x = cur === 'EUR' ? v : v * rate(cur);
  return money(x, cur, Math.abs(x - Math.round(x)) < 0.005 ? 0 : 2);
}
const gradersFor = () => (GRADE_BY_COUNTRY[S.country] || GRADE_EU).map(id => ({ id, ...GRADE_CO[id] }));
// Note la moins chère parmi les sociétés conseillées pour le pays de l'utilisateur, sans l'envoi. null : aucun prix relevé pour cette valeur.
function gradeFee(val) { const xs = gradersFor().map(g => ({ g, fee: gradeTier(g, val) })).filter(x => x.fee != null).sort((a, b) => a.fee - b.fee); return xs[0] || null; }
// Tri choisi par l'utilisateur : prix (par défaut) ou délai ; à égalité, l'ordre du pays. Sans prix ou sans délai relevé : à la fin.
function agSorted(p) {
  const by = S.agSort === 'delai' ? g => g.d : g => gradeTier(g, p), k = g => { const v = by(g); return v == null ? Infinity : v; };
  return gradersFor().map((g, i) => ({ g, i })).sort((a, b) => k(a.g) - k(b.g) || a.i - b.i).map(x => x.g);
}
function agWhere(p) {
  const list = agSorted(p), country = COUNTRY[S.country] || COUNTRY.FR, srt = S.agSort === 'delai' ? 'delai' : 'prix';
  // Replié sur une ligne (16/12/2026, Jérémie : « super long ») : la liste complète s'ouvre au toucher, ordre neutre inchangé
  return ctrPli('agwhere', F('Où faire grader'), F('{0} sociétés', list.length), `<div class="small">${F('Ton pays : {0}.', `<b>${esc(tr(country.name))}</b>`)} <a href="#/reglages">${F('Changer')}</a><br>${p != null ? F('Prix pour une carte de cette valeur, sans l’envoi.') : F('Prix pour une carte, sans l’envoi.')}</div>
  <div class="chips" role="group" aria-label="${F('Trier par')}"><span class="small" style="align-self:center">${F('Trier par')}</span>${[['prix', 'Prix'], ['delai', 'Délai']].map(([k, l]) => `<button class="chip${srt === k ? ' on' : ''}" data-act="agsort" data-v="${k}" aria-pressed="${srt === k}">${F(l)}</button>`).join('')}</div>
  ${list.map(g => { const fee = gradeTier(g, p); return `<a class="panel ag-co" href="${g.url}" target="_blank" rel="noopener">
    <span class="ag-co-top"><b>${esc(g.name)}</b><b class="num">${fee != null ? gradeTxt(fee) : F('voir le site')}</b></span>
    <span class="small">${esc(F(g.where))} · ${g.d != null ? F('Délai moyen : {0}', esc(F(g.days))) : esc(F(g.days))}${gradeCustoms(g) ? ' · ' + F('douane à prévoir') : ''}</span>
    ${g.info ? `<span class="ag-info">${esc(F(g.info))}</span>` : ''}
    <span class="small"><u>${F('Voir le site')}</u> · ${F(g.partner ? 'lien partenaire' : 'lien externe, sans commission')}</span></a>`; }).join('')}
  ${p != null && p < 50 && list.some(g => g.id === 'psa') ? `<div class="note">${F('Sous {0} de valeur, PSA rapporte rarement plus qu’il ne coûte : regarde les sociétés moins chères, ou regroupe plusieurs cartes dans un envoi.', eurR(50))}</div>` : ''}
  ${GRADE_ABROAD.has(S.country) ? `<div class="note">${F('Ces sociétés sont dans un autre pays : vérifie qu’elles acceptent le tien, et compte la douane à l’aller et au retour.')}</div>` : ''}
  ${list.some(g => g.cur && g.cur !== country.cur) ? `<a class="note" href="https://wise.prf.hn/click/camref:1100l6A6Lk" target="_blank" rel="noopener sponsored">${F('Payer dans une autre devise : Wise')} · <u>${F('lien partenaire')}</u></a>` : ''}
  <div class="small">${F('Ce n’est qu’un repère : choisis la société que tu préfères. Tarifs relevés le 25/11/2026 : vérifie le prix sur le site avant d’envoyer tes cartes, et assure le colis.')}</div>`);
}
function agFace(side) {
  const f = side === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[side] || {};
  if (!f.img || !f.L || !CTR.okd.has(f.img)) return null;
  const r = ctrResult(f.L, side); ctrCourbeLance(f.img, f.L, side); return r && !r.bad ? (ctrCourbeIgn(f.img) ? { ...r, courbe: true, psa: Math.min(r.psa, 9) } : ctrCourbeDe(f.img) ? { ...r, psa: Math.min(r.psa, 9), approx: ctrCourbeDe(f.img), img: f.img, L: f.L } : r) : null;
}
// Bordures pas symétriques par design (cartes cristal, certaines holo) : la comparaison avec l'image officielle corrige la mesure
function agRef(c) {
  if (!c) return '';
  const R = CTR.ref && CTR.ref.key === CTR.key ? CTR.ref : null;
  if (R && R.on && R.sh) return `<div class="small">${F('Recto comparé à l’image officielle de la carte.')}</div>`;
  if (R && R.wait) return `<div class="small">${F('Mesure de l’image officielle…')}</div>`;
  if (R && R.err) return `<div class="small">${F('Image officielle indisponible pour cette carte.')}</div>`;
  return `<div class="small">${F('Tu peux aussi comparer le recto à l’image officielle, si c’est bien la même impression.')}</div><button class="btn small" data-act="ctrref" data-v="1" style="align-self:center">${F('Comparer à l’image officielle')}</button>`;
}
// Choix de la carte sur « À grader ? » : nom (toutes langues) et numéro
function agSearch(v) {
  const box = document.getElementById('agres'); if (!box) return;
  const w = v.trim().toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) { box.innerHTML = ''; return; }
  const hits = CARDS.filter(c => !isHidden(c) && w.every(x => Object.values(c.n).some(n => n && n.toLowerCase().includes(x)) || String(c.num).toLowerCase() === x || numLabel(c).toLowerCase().startsWith(x)))
    .sort((a, b) => (b.set.date || '').localeCompare(a.set.date || '')).slice(0, 12);
  box.innerHTML = hits.length ? hits.map(c => `<button class="line" data-act="agcard" data-key="${esc(c.key)}" style="width:100%;text-align:left;background:none;border:0;font:inherit;color:inherit"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}${year(c.set) ? ' · ' + year(c.set) : ''}</span></span></button>`).join('') : `<div class="small">${F('Aucune carte trouvée.')}</div>`;
}
/* Verdict « À grader ? » (aussi sur « Ma carte », ma-carte.js). Depuis le 29/11/2026 (parcours carte unique validé par Jérémie) :
   il tient compte de l'état lu par l'Analyse complète (note maximale espérée, ctrNote). Sans état, un bon centrage ne suffit
   plus pour dire « Oui » : « À confirmer », car les coins, les bords et la surface pèsent plus que le centrage. */
// Cote de TON exemplaire (langue et 1re édition choisies au Scanner), comme ctrCote : sans ça, « À grader ? » comparait
// la cote anglaise (ex. Salamèche Team Rocket 50/82 : 2,30 € au lieu de 1,30 € en italien, 16/12/2026)
function agPrix(c) {
  const v = price(c); if (v == null || !PKM) return v;
  return v * ownLangK(c, CTR.lang) * (CTR.first && (c.f & 2) ? CTR_FIRST_K : 1);
}
/* Prix moyens des cartes notées PSA sur eBay (Jérémie, 16/12/2026 : « ça aurait du sens pour dire si ça vaut la peine de
   faire grader avant de donner notre avis »). Même source et même cache que l'Analyse complète (ctrPrixGrader) : prix
   DEMANDÉS, pas des ventes, c'est écrit sous le tableau. undefined : pas de carte ; null : en cours ; false : indisponible. */
function agEbay(c) {
  if (!c) return undefined;
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, v = PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', k = c.key + '|' + m + '|' + v;
  if (!CTR_PRIX.has(k)) {
    CTR_PRIX.set(k, null);
    fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c), m, sport: SPORT_ON ? '1' : '0', v }))
      .then(r => r.ok ? r.json() : false).catch(() => false).then(x => { CTR_PRIX.set(k, x || false); if (document.querySelector('.ag-verdict, .ctr-grader')) render(); });
  }
  return CTR_PRIX.get(k);
}
// Prix moyen demandé (en euros) d'une note PSA, 1re édition à part ; la médiane seulement sur 2 annonces ou plus. null : pas d'annonce.
function agPsaPrix(d, g, ed1) {
  if (!d) return null;
  const P = (ed1 ? d.psa1 : d.psa) || {}, cur = d.devise, e = x => x != null && cur ? enEur(+x, cur) : null;
  // Un gain ne se chiffre qu'avec au moins 3 annonces de cette note, au prix du milieu (17/12/2026 : une seule annonce à 499 € donnait « +422 € »)
  if ((P[g] || {}).moy != null) return P[g].n >= 3 ? e(P[g].med != null ? P[g].med : P[g].moy) : null;
  const n = !ed1 && ((d.notes || {}).PSA || {})[g];
  return n && n.med != null && n.n >= 2 ? e(n.med) : null;
}
function agCalc() {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, rr = agFace('recto'), rv = agFace('verso');
  // Bordure holo ou sans bordure : recto pas symétrique par design. Sans comparaison à l'image officielle, sa mesure
  // n'est qu'une indication et ne limite pas la note ; le verso fait foi.
  const uneven = CTR.type === 'full', rrOk = rr && !rr.courbe && (!uneven || rr.ref) ? rr : null, rvOk = rv && !rv.courbe ? rv : null;
  const psaCtr = Math.min(rrOk ? rrOk.psa : 10, rvOk ? rvOk.psa : 10), p = c ? agPrix(c) : sc ? sc.p : null;
  const lu = ctrIaFaces().length > 0, N = lu ? ctrNote() : null, psa = N ? Math.min(psaCtr, N.hi) : psaCtr;
  const fee = gradeFee(p), ed1 = !!(c && CTR.first && (c.f & 2)), d = agEbay(c);
  // Prix gradés PSA 8, 9, 10 ; une note plus chère que celle du dessus n'est pas la même carte (Dracolosse, ctrPrixGrader)
  const gp = {}; for (const g of [8, 9, 10]) gp[g] = agPsaPrix(d, g, ed1);
  if (gp[8] != null && gp[9] != null && gp[8] > gp[9]) gp[8] = null;
  if (gp[9] != null && gp[10] != null && gp[9] > gp[10]) gp[9] = null;
  // Gain une fois notée : prix PSA visé − frais PSA (selon la valeur déclarée) et envoi − prix brut
  const psaCo = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], gv = psa >= 8 ? gp[Math.min(10, psa)] : null;
  const frais = gv != null && psaCo ? gradeTier(psaCo, gv) : null, gain = gv != null && frais != null && p != null ? gv - frais - GRADE_SHIP - (PKM ? roundP(p) : p) : null; // cote arrondie, comme affichée
  let verdict, why, cls;
  if (!rr && !rv && !N) return { c, sc, rr, rv, uneven, rrOk, psa, psaCtr, p, fee, N, vide: true };
  if (!rrOk && !rvOk && !N && (rr || rv || {}).courbe) { verdict = 'À confirmer'; why = F('Carte courbée : le centrage n’est pas compté. Refais la photo avec la carte dans un toploader ou sous une vitre.'); cls = 'mid'; }
  else if (!rrOk && !rvOk && !N) { verdict = 'À confirmer'; why = F('Les bordures du recto de cette carte ne sont pas égales : mesure le verso pour une note fiable.'); cls = 'mid'; }
  else if (psa <= 7) { verdict = 'Plutôt non'; why = N && N.hi < psaCtr ? F('L’état limite la note à PSA {0} au mieux.', psa) : F('Le centrage limite la note à PSA {0} au mieux.', psa); cls = 'no'; }
  else if (gain != null && gain <= 0) { verdict = 'Plutôt non'; why = F('En PSA {0}, elle se vend environ {1} sur eBay : moins que sa cote ({2}) plus la gradation et l’envoi ({3}).', psa, eur(gv), eurC(p), eurR(frais + GRADE_SHIP)); cls = 'no'; }
  else if (gain != null && !N) { verdict = 'À confirmer'; why = F('En PSA {0}, elle rapporterait environ {1} de plus qu’en brut, frais compris. Il reste à voir les coins, les bords et la surface avant de payer une gradation.', psa, eur(gain)); cls = 'mid'; }
  else if (gain != null) { verdict = 'Oui, ça peut valoir le coup'; why = F('Note maximale espérée : PSA {0}. Elle rapporterait environ {1} de plus qu’en brut, frais compris.', psa, eur(gain)); cls = 'yes'; }
  else if ((c || sc) && p != null && fee && p < fee.fee + GRADE_SHIP) { verdict = 'Plutôt non'; why = F('La carte vaut environ {0} : moins qu’une note et son envoi (environ {1}).', eurC(p), eurR(fee.fee + GRADE_SHIP)); cls = 'no'; }
  else if (!N) { verdict = 'À confirmer'; why = F('Le centrage permet un PSA {0}. Il reste à voir les coins, les bords et la surface avant de payer une gradation.', psa); cls = 'mid';
    // Trop peu d'annonces pour chiffrer : on le dit, avec le lien vers celles qui existent
    const pg = d && ((ed1 ? d.psa1 : d.psa) || {})[Math.min(10, psa)];
    if (pg && pg.n < 3) why += ' ' + F('Pas assez d’annonces PSA {0} pour chiffrer le gain.', psa) + (pg.url ? ` <a href="${esc(ebayLink(pg.url).url)}" target="_blank" rel="noopener sponsored">${F('Voir sur eBay')}</a> <span class="small">(${esc(linkTag(ebayLink(pg.url)))})</span>` : ''); }
  else if (psa >= 9) { verdict = 'Oui, ça peut valoir le coup'; why = F('Note maximale espérée : PSA {0}, centrage et état compris.', psa); cls = 'yes'; }
  else { verdict = 'À voir'; why = F('PSA 8 au mieux : la note rapporte moins.'); cls = 'mid'; }
  // Palier PSA appliqué (valeur maximale en euros), pour expliquer les frais
  const tr0 = gv != null && psaCo ? psaCo.tiers.find(([, m]) => m == null || gv * (psaCo.cur === 'EUR' ? 1 : rate(psaCo.cur) || 1) <= m) : null;
  const cap = tr0 && tr0[1] != null ? tr0[1] / (psaCo.cur === 'EUR' ? 1 : rate(psaCo.cur) || 1) : null;
  return { c, sc, rr, rv, uneven, rrOk, psa, psaCtr, p, fee, N, verdict, why, cls, gp, d, gain, gv, frais, cap };
}
function viewAGrader() {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, rr = agFace('recto'), rv = agFace('verso');
  const top = `<div class="top top-start">${backBtn()}<h1 class="title">${F('À grader ?')}</h1></div>`;
  if (!rr && !rv) return `${top}${videRiche({ demo: 'grader', titre: F('Ta carte vaut-elle le grading ?'), texte: F('On mesure le centrage sur ta photo, puis on compare le prix de la carte gradée au coût du grading.'), points: [F('Note la plus probable'), F('Ce que ça peut te rapporter, frais compris')], actions: [['#/scanner', F('Scanner ma carte'), true]] })}${tabs('')}`; // un seul chemin de mesure (17/12/2026)
  const A = agCalc(), { uneven, rrOk, psa, p, fee, verdict, why, cls } = A;
  const fr = r => r ? `${r.lr}/${100 - r.lr} · ${r.tb}/${100 - r.tb}` : '—', frLab = r => r && r.ecard ? ` <span class="ag-sub">${F('haut/droite · gauche/bas')}</span>` : '';
  const q = c ? (PKM ? cardName(c, 'en') || cardName(c) : c.n.en || cardName(c)) + ' ' + (PKM ? numLabel(c) : c.num) : sc ? sc.q : '';
  const soldL = g => ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q + ' PSA ' + g)}&LH_Sold=1&LH_Complete=1`);
  const sold = g => soldL(g).url;
  const row = (lab, val, on) => `<div class="ag-row${on ? ' on' : ''}"><span>${lab}</span><b class="num">${val}</b></div>`;
  return `${top}<div class="pad stack" style="gap:14px">
  ${c && !CTR.pick ? `<div class="panel row ag-card" style="gap:14px;align-items:center"><span class="ag-thumb">${cimg(c)}</span><span class="stack" style="gap:4px;align-items:flex-start"><b style="font-size:var(--t-l)">${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span><button class="linkbtn small" data-act="agpick">${F('Ce n’est pas la bonne carte ?')}</button></span></div>`
    : sc && !CTR.pick ? `<div class="panel row ag-card" style="gap:14px;align-items:center"><a class="ag-thumb" href="${sc.href}">${sc.thumb}</a><span class="stack" style="gap:4px;align-items:flex-start"><b style="font-size:var(--t-l)">${esc(sc.name)}</b><span class="small">${esc(sc.sub)}</span><button class="linkbtn small" data-act="agpick">${F('Ce n’est pas la bonne carte ?')}</button></span></div>`
    : SPORT_ON && window.CallItSport ? CallItSport.agPick() : `<div class="panel stack" style="gap:8px"><b style="font-size:var(--t-m)">${F('Quelle carte ?')}</b><input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div></div>`}
  <div class="ag-verdict ${cls}" data-reveal="ag"><div class="small">${F('À grader ?')}</div><b class="ag-big">${F(verdict)}</b>
    ${rrOk || rv ? `<span class="ag-pill">${F('Note visée : PSA {0} au mieux', psa)}</span>` : ''}
    <div class="ag-line"><span>${F('Recto')}${rr && !rrOk ? ' · ' + F('indication') : ''}${frLab(rr)}</span><b class="num">${fr(rr)}</b></div><div class="ag-line"><span>${F('Verso')}</span><b class="num">${fr(rv)}</b></div>
    <div class="ag-line"><span>${F('Coins, bords et surface')}</span><b class="num">${A.N ? F('PSA {0} au mieux', A.N.hi) : '—'}</b></div>
    <div class="ag-why">${why}</div></div>
  ${A.N ? '' : `<a class="btn primary" href="#/scanner${CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''}" style="align-self:center">${F('Voir l’état de la carte')}</a>`}
  ${(uneven || CTR.type === 'ecard') && rr ? `<div class="panel stack" style="gap:8px"><b style="font-size:var(--t-m)">${F('Le verso compte beaucoup ici')}</b><div class="small">${F('Sur ce type de carte, les bordures du recto ne sont pas égales par design. Le verso, avec sa bordure bleue identique sur toutes les cartes, donne la mesure la plus fiable du centrage.')}</div>${uneven ? agRef(c) : ''}</div>` : ''}
  ${!rr || !rv ? `<a class="btn${(uneven || CTR.type === 'ecard') && !rv ? ' primary' : ''}" href="#/centrage" data-act="ctrside" data-v="${rr ? 'verso' : 'recto'}" style="align-self:center">${F(rr ? 'Mesurer aussi le verso' : 'Mesurer aussi le recto')}</a>` : ''}
  ${c || sc ? `<div class="panel stack" style="gap:2px"><h2 class="h2" style="margin-bottom:6px">${F('Prix selon la note')}</h2>
    ${sc ? row(F(sc.how === 'moi' ? 'Sans note (ma valeur)' : 'Sans note (prix payé)'), p != null ? eur(p) : '—', false) : row(F('Sans note (cote Cardmarket)'), eurC(p), false)}
    ${[8, 9, 10].map(g => row(`PSA ${g}${g === psa && (rrOk || rv) ? ' · ' + F('ta note visée') : ''}`, `<a href="${esc(sold(g))}" target="_blank" rel="${soldL(g).partner ? 'sponsored ' : ''}noopener">${A.gp && A.gp[g] != null ? eur(A.gp[g]) : A.d === null ? '…' : F('Ventes eBay')}</a>`, g === psa && (rrOk || rv))).join('')}
    ${A.gain != null ? `<div class="ag-calc"><div class="ag-row"><span>${F('Gain avec PSA {0}', psa)}</span><b class="num ${A.gain > 0 ? 'gain' : 'loss'}">${A.gain > 0 ? '+' : '−'}${eur(Math.abs(A.gain))}</b></div><div class="small">${F('{0} en PSA {1} − {2} de frais PSA − {3} d’envoi − {4} en brut', eur(A.gv), psa, eur(A.frais), eur(GRADE_SHIP), eurC(p))}</div>${A.cap != null ? `<div class="small">${F('Frais PSA : {0} pour une valeur jusqu’à {1}, soit {2} % du prix en PSA {3}.', eur(A.frais), eurR(A.cap), Math.max(1, Math.round(A.frais / A.gv * 100)), psa)}</div>` : ''}</div>` : ''}
    <div class="small" style="margin-top:8px">${A.gp && [8, 9, 10].some(g => A.gp[g] != null) ? F('Prix PSA demandés sur eBay, pas des ventes.') + ' ' : ''}${ebayLink(ebayHome() + '/').partner ? F('Liens partenaires eBay.') : ''}</div></div>` : ''}
  ${agWhere(p)}
  ${sc ? `<div class="panel stack" style="gap:6px"><h2 class="h2">${F('Population PSA')}</h2><div class="small">${F('Combien d’exemplaires ont été notés, et combien en 10 : plus une note est rare, plus l’écart de prix est grand.')}</div><a class="extlink" href="https://www.psacard.com/pop" target="_blank" rel="noopener"><b>${F('Rapport de population PSA')}</b><span class="small">${F('lien externe')}</span></a></div>` : ''}
  ${c ? `<div class="stack" style="gap:8px"><h2 class="h2">${F('Tendance')}</h2><div class="panel stack" style="gap:6px" id="hist" data-cm="${c.cm || ''}" data-key="${esc(c.key)}">${c.cm ? `<div class="small">${F('Chargement de l’historique…')}</div>` : `<div class="small">${F('Pas d’historique : cette carte n’est pas sur Cardmarket.')}</div>`}</div></div>
  <div class="panel stack" style="gap:6px"><h2 class="h2">${F('Population PSA')}</h2><div class="small">${F('Combien d’exemplaires ont été notés, et combien en 10 : plus une note est rare, plus l’écart de prix est grand.')}</div><a class="extlink" href="https://www.psacard.com/pop" target="_blank" rel="noopener"><b>${F('Rapport de population PSA')}</b><span class="small">${F('lien externe')}</span></a></div>` : ''}
  ${A.N ? '' : `<div class="small">${F('Le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</div>`}
  ${guideLinks([['gradation', 'Faire grader ses cartes'], ['estimer-note-psa', 'Estimer la note PSA']])}
  </div>${tabs('')}`;
}
// Loupe : agrandit la photo d'origine (pleine résolution) autour du trait choisi, pour le placer au pixel près
// Mise à jour sur place (sans recharger la page) : traits, résultat, croix et loupe
function ctrSoft() {
  if (!CTR.L || !document.getElementById('ctrwrap')) { render(); return; }
  document.querySelectorAll('#ctrwrap .ctr-line').forEach(el => { const i = +el.dataset.i; el.classList.toggle('sel', i === CTR.sel); el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; });
  const tmp = document.createElement('div'); tmp.innerHTML = viewCentrage(parseHash().q);
  for (const k of ['.ctr-tools', '.panel.stack']) { const n = tmp.querySelector(k), o = app.querySelector(k); if (n && o) { const v = o.querySelector('#ctrq'); const val = v && v.value; o.replaceWith(n); if (val) n.querySelector('#ctrq').value = val; } }
  ctrLoupe();
}
function ctrLoupe() {
  const wrap = document.getElementById('ctrwrap'), lp = document.getElementById('ctrloupe'); if (!wrap || !lp || !CTR.L) return;
  const i = CTR.sel, v = i < 4, Z = 6, ww = wrap.clientWidth, wh = wrap.clientHeight, lw = lp.clientWidth, lh = lp.clientHeight;
  const x = v ? CTR.L[i] : (CTR.L[1] + CTR.L[2]) / 2, y = v ? (CTR.L[5] + CTR.L[6]) / 2 : CTR.L[i];
  // La photo n'est reposée que si elle a changé : relire une image de plusieurs Mo à chaque mouvement du doigt ralentirait le glisser
  if (lp._src !== CTR.img) { lp.style.backgroundImage = `url("${ctrSrc(CTR.img)}")`; lp._src = CTR.img; }
  lp.style.backgroundSize = `${ww * Z}px ${wh * Z}px`;
  lp.style.backgroundPosition = `${lw / 2 - x / 100 * ww * Z}px ${lh / 2 - y / 100 * wh * Z}px`;
  lp.className = 'ctr-loupe ' + (v ? 'v' : 'h') + (i % 4 === 0 || i % 4 === 3 ? ' out' : ' in');
}
function ctrLoad(file) {
  const r = new FileReader(), fail = () => toast(F('Cette photo ne s’ouvre pas. Reprends-la, ou choisis une photo JPEG ou PNG.'));
  r.onerror = fail;
  r.onload = () => { const img = new Image(); img.onerror = fail; img.onload = () => { CTR.img = r.result; CTR.asp = img.naturalWidth / img.naturalHeight; try { CTR.L = ctrDetect(img); } catch (e) { CTR.L = [3, 8, 92, 97, 3, 8, 92, 97]; } CTR.sel = 0; render(); }; img.src = r.result; };
  r.readAsDataURL(file);
}
// Glisser un trait : on prend le trait le plus proche du doigt, dans le bon sens
// Photo du centrage : un doigt déplace le trait le plus proche, deux doigts zooment et déplacent la photo
const CTRP = new Map(); let ctrDrag = null, ctrPinch = null;
const ctrZoomTo = (z, mx, my) => {
  const sc = document.getElementById('ctrscroll'), wrap = document.getElementById('ctrwrap'); if (!sc || !wrap) return;
  const oz = CTR.zoom || 1, nz = Math.max(1, Math.min(6, z)), r = sc.getBoundingClientRect();
  const ox = mx == null ? r.width / 2 : mx - r.left, oy = my == null ? r.height / 2 : my - r.top;
  const cx = (sc.scrollLeft + ox) / oz, cy = (sc.scrollTop + oy) / oz;
  CTR.zoom = nz; wrap.style.width = nz * 100 + '%';
  sc.scrollLeft = cx * nz - ox; sc.scrollTop = cy * nz - oy; CTR.sx = sc.scrollLeft; CTR.sy = sc.scrollTop;
  const z2 = document.querySelector('[data-act="ctrzoom"] + span'); if (z2) z2.textContent = F('Zoom') + ' ×' + Math.round(nz * 10) / 10;
};
/* Défiler la page sans bouger les traits (30/11/2026, retour d'un testeur sur téléphone : « dès que je défilais, les traits
   rouges et bleus bougeaient »). Au doigt, la photo laisse défiler la page, et un trait ne se prend que :
   - s'il est sous le doigt (à CTR_GRAB pixels près) ;
   - trait vertical (gauche, droite) : si le doigt part sur le côté ; vers le haut ou le bas, c'est la page qui défile ;
   - trait horizontal (haut, bas) : si le doigt reste posé un instant (CTR_HOLD ms) avant de glisser ; sinon la page défile.
   Un simple appui choisit le trait le plus proche (pour la loupe et les flèches). À la souris, rien ne change. */
const CTR_GRAB = 26, CTR_HOLD = 220;
const ctrNear = (wrap, x, y) => {
  const rc = wrap.getBoundingClientRect(), px = (x - rc.left) / rc.width * 100, py = (y - rc.top) / rc.height * 100;
  let best = CTR.sel, dist = 1e9;
  CTR.L.forEach((v, i) => { const dd = i < 4 ? Math.abs(v - px) * rc.width / 100 : Math.abs(v - py) * rc.height / 100; if (dd < dist) { dist = dd; best = i; } });
  return { best, dist };
};
// Deux doigts : zoom de la photo, pas de la page. Trait pris : la page ne défile pas pendant qu'on le glisse.
document.addEventListener('touchstart', e => {
  const wrap = e.target.closest && e.target.closest('#ctrwrap'); if (!wrap || !CTR.L || CTR.okd.has(CTR.img)) return;
  if (e.touches.length >= 2 && e.cancelable) e.preventDefault();
}, { passive: false });
document.addEventListener('touchmove', e => {
  if (!e.cancelable || !CTR.L) return;
  if ((ctrDrag && ctrDrag.armed) || ((ctrPinch || window.CTR_FIGE) && e.target.closest && e.target.closest('#ctrwrap'))) e.preventDefault();
}, { passive: false });
document.addEventListener('pointerdown', e => {
  const wrap = e.target.closest && e.target.closest('#ctrwrap'); if (!wrap || !CTR.L) return;
  const locked = CTR.okd.has(CTR.img); // contours validés : les traits ne bougent plus (« Modifier les contours » les débloque)
  // Photo bloquée (bouton cadenas de « Vérifier le centrage », 07/12/2026) : au doigt, le trait le plus proche se prend tout de
  // suite, comme à la souris ; la page ne défile pas depuis la photo (touch-action: none sur .vc-bloque)
  const fige = !!(window.CTR_FIGE && wrap.closest('.vc-bloque')), touch = e.pointerType === 'touch' && !fige;
  if (!locked && !touch) e.preventDefault(); CTRP.set(e.pointerId, [e.clientX, e.clientY]);
  if (CTRP.size === 2) {
    if (ctrDrag) { CTR.L[ctrDrag.i] = ctrDrag.v0; const el = wrap.querySelector(`[data-i="${ctrDrag.i}"]`); if (el) el.style[ctrDrag.i < 4 ? 'left' : 'top'] = ctrDrag.v0 + '%'; ctrDrag = null; wrap.classList.remove('ctr-bouge'); }
    const [a, b] = [...CTRP.values()], sc = document.getElementById('ctrscroll');
    ctrPinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z0: CTR.zoom || 1, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s0: [sc.scrollLeft, sc.scrollTop] };
    return;
  }
  if (CTRP.size > 2 || ctrPinch || locked) return;
  const { best, dist } = ctrNear(wrap, e.clientX, e.clientY);
  // Au doigt : rien ne bouge encore ; le premier mouvement dit si on prend le trait ou si on fait défiler la page
  if (touch) { ctrDrag = { id: e.pointerId, i: best, v0: CTR.L[best], moved: false, x0: e.clientX, y0: e.clientY, tap: true, near: dist <= CTR_GRAB, t0: e.timeStamp }; return; }
  CTR.sel = best; ctrDrag = { id: e.pointerId, i: best, v0: CTR.L[best], moved: false, x0: e.clientX, y0: e.clientY, armed: true };
  wrap.querySelectorAll('.ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === best)); wrap.classList.add('ctr-bouge'); ctrLoupe();
});
document.addEventListener('pointermove', e => {
  if (!CTRP.has(e.pointerId)) return;
  CTRP.set(e.pointerId, [e.clientX, e.clientY]);
  const wrap = document.getElementById('ctrwrap'); if (!wrap) return;
  if (ctrPinch && CTRP.size >= 2) {
    const [a, b] = [...CTRP.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], sc = document.getElementById('ctrscroll');
    sc.scrollLeft = ctrPinch.s0[0] - (m[0] - ctrPinch.m0[0]); sc.scrollTop = ctrPinch.s0[1] - (m[1] - ctrPinch.m0[1]);
    ctrZoomTo(ctrPinch.z0 * d / ctrPinch.d0, m[0], m[1]);
    const nz = CTR.zoom; ctrPinch.z0 = nz; ctrPinch.d0 = d; ctrPinch.m0 = m; ctrPinch.s0 = [sc.scrollLeft, sc.scrollTop];
    return;
  }
  if (!ctrDrag || ctrDrag.id !== e.pointerId) return;
  if (ctrDrag.tap) {
    const dx = e.clientX - ctrDrag.x0, dy = e.clientY - ctrDrag.y0; if (Math.hypot(dx, dy) < 4) return;
    const i = ctrDrag.i, take = ctrDrag.near && !ctrDrag.moved && (i < 4 ? Math.abs(dx) > Math.abs(dy) : e.timeStamp - ctrDrag.t0 >= CTR_HOLD);
    if (!take) { ctrDrag.moved = true; return; } // la page défile : le trait ne bouge pas
    ctrDrag.tap = false; ctrDrag.armed = true; CTR.sel = i;
    wrap.querySelectorAll('.ctr-line').forEach(el => el.classList.toggle('sel', +el.dataset.i === i)); wrap.classList.add('ctr-bouge'); ctrLoupe();
  }
  if (!ctrDrag.moved && Math.hypot(e.clientX - ctrDrag.x0, e.clientY - ctrDrag.y0) < 3) return;
  ctrDrag.moved = true;
  const rc = wrap.getBoundingClientRect(), i = ctrDrag.i, x = (e.clientX - rc.left) / rc.width * 100, y = (e.clientY - rc.top) / rc.height * 100;
  CTR.L[i] = Math.max(0, Math.min(100, i < 4 ? x : y));
  const el = wrap.querySelector(`[data-i="${i}"]`); if (el) el.style[i < 4 ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
});
// La petite vue zoomée se règle aussi au doigt : le trait choisi bouge finement (6 fois moins vite)
let ctrLp = null;
document.addEventListener('pointerdown', e => {
  const lp = e.target.closest && e.target.closest('#ctrloupe'); if (!lp || !CTR.L) return;
  e.preventDefault(); const wrap = document.getElementById('ctrwrap'); if (!wrap) return;
  ctrLp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, v0: CTR.L[CTR.sel], w: wrap.clientWidth * 6, h: wrap.clientHeight * 6 };
});
document.addEventListener('pointermove', e => {
  if (!ctrLp || ctrLp.id !== e.pointerId) return; const i = CTR.sel, v = i < 4;
  CTR.L[i] = Math.max(0, Math.min(100, ctrLp.v0 + (v ? (e.clientX - ctrLp.x0) / ctrLp.w : (e.clientY - ctrLp.y0) / ctrLp.h) * 100));
  const el = document.querySelector(`#ctrwrap [data-i="${i}"]`); if (el) el.style[v ? 'left' : 'top'] = CTR.L[i] + '%'; ctrLoupe();
});
const ctrLpUp = e => {
  if (!ctrLp || ctrLp.id !== e.pointerId) return;
  // La page a défilé (loupe d'un trait vertical : le doigt peut monter ou descendre pour défiler) : le trait revient où il était
  if (e.type === 'pointercancel') { CTR.L[CTR.sel] = ctrLp.v0; ctrLp = null; ctrSoft(); return; }
  ctrLp = null; render();
};
document.addEventListener('pointerup', ctrLpUp); document.addEventListener('pointercancel', ctrLpUp);
const ctrUp = e => {
  if (!CTRP.has(e.pointerId)) return; CTRP.delete(e.pointerId);
  if (ctrPinch) { if (CTRP.size === 0) ctrPinch = null; return; }
  if (ctrDrag && ctrDrag.id === e.pointerId) {
    const d = ctrDrag, wr = document.getElementById('ctrwrap'); ctrDrag = null; if (wr) wr.classList.remove('ctr-bouge');
    if (d.tap) { if (e.type === 'pointerup' && !d.moved && CTR.sel !== d.i) { CTR.sel = d.i; ctrSoft(); } return; } // simple appui : choisir le trait
    if (e.type === 'pointercancel' && !d.moved) { CTR.L[d.i] = d.v0; ctrSoft(); return; } // geste repris par le navigateur : le trait reste où il était
    render();
  }
};
document.addEventListener('pointerup', ctrUp); document.addEventListener('pointercancel', ctrUp);
document.addEventListener('scroll', e => { if (e.target && e.target.id === 'ctrscroll') { CTR.sx = e.target.scrollLeft; CTR.sy = e.target.scrollTop; } }, true);
function authGuide(c) {
  const tips = [...AUTH_TIPS.common, ...(AUTH_TIPS[GAME] || []), ...(isVintage(c) ? AUTH_TIPS.pkmVintage : []), AUTH_TIPS.graded];
  const size = GI.size || '63 × 88 mm';
  return `<div class="pad" style="margin-top:12px"><details class="panel authguide"><summary>${icon('ruler', 20)}<span><b>Vérifier l’authenticité</b><span class="small">Les premiers contrôles à faire soi-même</span></span></summary>
  <ol>${tips.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d.replace('{size}', size))}</span></li>`).join('')}</ol>
  <div class="small">Ces contrôles éliminent la plupart des contrefaçons, mais aucun n’est une garantie. Pour une carte de valeur, la gradation par une société reconnue reste la meilleure preuve.</div>${guideLinks([['fausse-carte', 'Reconnaître une fausse carte']])}</details></div>`;
}
/* Premier lancement : illustrations du jeu choisi. Pour les autres jeux : [nom anglais, numéro préféré] ;
   sans numéro (ou s'il manque), la version la plus chère qui a une image. */
const WELCOME_ART = {
  mtg: [['Serra Angel', '39'], ['Black Lotus', '232'], ['Shivan Dragon', '174'], ['Lightning Bolt', '161'], ['Counterspell', '54']],
  ygo: [['Dark Magician', 'LOB-005'], ['Dark Magician Girl', 'MFC-000'], ['Blue-Eyes White Dragon', 'LOB-001'], ['Exodia the Forbidden One', 'LOB-124'], ['Stardust Dragon']],
  op: [['Nami', 'EB05-055 p3'], ['Monkey.D.Luffy', 'P-001 p2'], ['Roronoa Zoro', 'OP09-076 p2'], ['Shanks', 'OP01-120 p2'], ['Rocks.D.Xebec', 'OP17-039 p1']],
  lor: [['Elsa - Snow Queen'], ['Mickey Mouse - Brave Little Prince', '242'], ['Mickey Mouse - Brave Little Tailor'], ['Maleficent - Monstrous Dragon'], ['Tinker Bell - Giant Fairy']],
  fab: [['Dorinthea Ironsong'], ['Heart of Fyendal (Blue)'], ['Briar, Warden of Thorns'], ['Kano, Dracai of Aether'], ['Snatch (Red)']],
  rb: [['Jinx - Loose Cannon'], ['Ahri - Nine-Tailed Fox (Signature)'], ['Yasuo - Unforgiven'], ['Teemo - Scout'], ["Kai'Sa - Survivor"]],
  gun: [['Gundam', 'GD01-001'], ['Wing Gundam Zero'], ['Unicorn Gundam (Destroy Mode)'], ["Char's Gelgoog"], ['Strike Freedom Gundam']],
  dg: [['Omnimon'], ['WarGreymon'], ['MetalGarurumon'], ['Agumon'], ['Imperialdramon Paladin Mode']]
};
// Ordre : [0] beauté, [1] investir et revendre (une carte qui vaut cher), [2] et [3] un peu des deux, [4] tournoi.
// Tournoi : la carte phare du deck le plus joué du moment (data/meta, comme le visage Joueur), sinon la carte [4] ci-dessus.
function welcomeArt() {
  const W = PKM ? ['en:sv01:210', 'en:sv08.5:156', 'en:sv08.5:164', 'en:sv08.5:155', 'en:sv08.5:165'] : (WELCOME_ART[GAME] || []).map(([name, num]) => {
    const cs = CARDS.filter(c => c.n.en === name && hasImg(c));
    const pick = (num && cs.find(c => c.num === num && (GAME !== 'mtg' || ['lea', 'leb'].includes(c.set.id)))) || cs.sort((x, y) => (price(y) || 0) - (price(x) || 0))[0];
    return pick ? pick.key : '';
  });
  const decks = ((META && META.decks) || []).slice().sort((a, b) => (b.n || 0) - (a.n || 0));
  for (const d of decks) { const c = deckCard(d); if (c && hasImg(c) && !W.slice(0, 4).includes(c.key)) { if (!PKM || cardName(c) !== cardName(BYKEY.get(W[4]) || c)) W[4] = c.key; break; } }
  return W;
}
/* Premier lancement */
const PITCH = [['search', 'La vraie cote de tes cartes', 'Prix Cardmarket du jour, historique et versions, dans ta devise.'],
  ['heart', 'Ta collection et tes envies', 'Ajoute une carte en deux gestes, suis sa valeur, note ce que tu cherches.'],
  ['shield', 'Rien n’est gardé chez nous', 'Ta collection reste sur ton appareil. Pas d’adresse, pas de téléphone, pas de carte bancaire. La sauvegarde en ligne est une option.']];
// Version courte (écran de bienvenue) : une ligne par point, pour voir le choix sans faire défiler
const PITCH_SHORT = ['Prix Cardmarket du jour, dans ta devise.', 'Ajoute une carte en deux gestes.', 'Pas d’adresse, pas de téléphone, pas de carte bancaire.'];
const PITCH0 = [PITCH[0], PITCH_SHORT[0]];
// Cartes de sport : pas de cote Cardmarket, la valeur vient des ventes eBay (appelé à chaque changement de jeu)
function pitchForGame() {
  if (SPORT_ON) { PITCH[0] = ['search', 'La valeur de tes cartes', 'Les ventes réussies sur eBay pour chaque carte, dans ta devise.']; PITCH_SHORT[0] = 'Les ventes réussies sur eBay, dans ta devise.'; }
  else { PITCH[0] = PITCH0[0]; PITCH_SHORT[0] = PITCH0[1]; }
}
pitchForGame();
function pitchList(short) {
  return `<div class="pitch${short ? ' pitch-short' : ''}">${PITCH.map(([ic, t, d], i) => `<div class="pitch-i"><span class="pitch-ic">${icon(ic, short ? 16 : 18)}</span><div><b>${t}</b><div class="small">${short ? PITCH_SHORT[i] : d}</div></div></div>`).join('')}</div>`;
}
// Choix des langues : celles qu'on suit (avec −) et les autres à ajouter (avec +)
function langPicker() {
  const ex = excluded(), on = LANGS.filter(([c]) => !ex.has(c)), off = LANGS.filter(([c]) => ex.has(c));
  return `<div class="chips wrap">${on.map(([c, n]) => `<button class="chip on lp-chip" data-act="lang" data-v="${c}" aria-label="${esc(F('Retirer {0}', tr(n)))}">${esc(n)} <span class="lp-pm">−</span></button>`).join('')}</div>
  ${off.length ? `<div class="small" style="margin-top:2px">Ajouter une langue</div><div class="chips wrap">${off.map(([c, n]) => `<button class="chip lp-chip" data-act="lang" data-v="${c}" aria-label="${esc(F('Ajouter {0}', tr(n)))}"><span class="lp-pm">+</span> ${esc(n)}</button>`).join('')}</div>` : ''}`;
}
/* Premier lancement, étape 2 : pays (devise) et langues collectionnées */
// Rubrique Guides du site (pages générées par outils/pages_seo.py), selon la langue de l'appli
const GUIDES_DIR = { fr: 'fr/guides', it: 'it/guide', en: 'en/guides', de: 'de/ratgeber', es: 'es/guias' };
// Guides placés là où ils servent (30/11/2026) : adresse d'un guide dans la langue de l'appli (même « id » que guides/<langue>/*.html).
// Sans traduction dans la langue de l'appli : l'anglais, sinon le français.
const GUIDE_SLUG = {
  'valeur-carte': { fr: 'valeur-carte-pokemon', it: 'quanto-vale-carta-pokemon', en: 'pokemon-card-value', de: 'pokemon-karten-wert', es: 'cuanto-vale-carta-pokemon' },
  'fausse-carte': { fr: 'fausse-carte-pokemon', it: 'carte-pokemon-false', en: 'fake-pokemon-cards', de: 'fake-pokemon-karten-erkennen', es: 'cartas-pokemon-falsas' },
  gradation: { fr: 'faire-grader-cartes-pokemon', it: 'gradare-carte-pokemon', en: 'grading-pokemon-cards', de: 'pokemon-karten-graden', es: 'gradear-cartas-pokemon' },
  'estimer-note-psa': { fr: 'estimer-note-psa-carte-pokemon', it: 'stimare-voto-psa-carta-pokemon', en: 'estimate-psa-grade-pokemon-card' },
  vendre: { fr: 'vendre-cartes-pokemon', it: 'vendere-carte-pokemon', en: 'sell-pokemon-cards', de: 'pokemon-karten-verkaufen', es: 'vender-cartas-pokemon' }
};
function guideHref(id) {
  const s = GUIDE_SLUG[id] || {}, l = s[UI] ? UI : s.en ? 'en' : 'fr';
  return s[l] ? `/${GUIDES_DIR[l]}/${s[l]}.html` : `/${GUIDES_DIR[UI] || 'fr/guides'}/`;
}
// Une ligne « Guides » avec un ou plusieurs liens [id, titre] (Pokémon seulement : les guides parlent de Pokémon)
function guideLinks(list) {
  if (!PKM || !list.length) return '';
  return `<div class="guide-links small"><span class="guide-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg></span><span>${F('Guide : {0}', list.map(([id, t]) => `<a href="${guideHref(id)}">${tr(t)}</a>`).join(' · '))}</span></div>`;
}
const uiLangSel = () => `<select data-act="uilang" aria-label="Langue de l'appli" data-noi18n>${Object.entries(UI_LANGS).map(([c, n]) => `<option value="${c}" ${UI === c ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
/* Première ouverture (12/12/2026, demande de Jérémie, sur le modèle de l'accueil de l'appli PSA) : trois temps sur la
   nébuleuse, un bouton vert par écran et « Passer » toujours visible.
   1. Bienvenue : ce qu'on peut faire dans CallIt! (plus de « Tu collectionnes pour quoi ? », un seul visage depuis le 11/12).
   2. Tes jeux : un ou plusieurs (S.jeux), Sport compris (remis le 12/12/2026, Jérémie : « le sport arrive »).
   3. Tes préférés : un écran par jeu choisi (revenus.js, window.CallItRevenus.intro), puis l'accueil. */
let introStep = 0;
const INTRO_ANIM = ((location.search.match(/[?&]anim=([ABCD0])/) || [])[1]) || 'D'; // D (choix de Jérémie, 12/12) : la question arrive en fondu, puis les réponses en courbe ; essais : ?anim=A/B/C, ?anim=0 = sans
const introGames = () => { const j = Array.isArray(S.jeux) && S.jeux.length ? S.jeux : myGames(); return j.filter(k => GAMES[k] && (k !== 'pkm' || PKM)); };
// Pictos dessinés pour l'intro (12/12/2026) : cartes en éventail, carte et ses bordures mesurées, partage, carte et loupe.
// Le fond plein (#192b24 = vert à 14 % sur le fond sombre) cache ce qui passe derrière.
const INTRO_ICO = {
  col: '<rect x="3.6" y="6" width="9.5" height="13.3" rx="1.6" transform="rotate(-15 8.3 12.6)" fill="#192b24"/><rect x="10.9" y="6" width="9.5" height="13.3" rx="1.6" transform="rotate(15 15.7 12.6)" fill="#192b24"/><rect x="7.25" y="3.4" width="9.5" height="13.3" rx="1.6" fill="#192b24"/><rect x="7.25" y="3.4" width="9.5" height="13.3" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M10 13.5h4" stroke-width="1.4"/>',
  mes: '<rect x="6.3" y="2.5" width="11.4" height="16" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M9 2.5v16M15 2.5v16M6.3 5.3h11.4M6.3 15.7h11.4" stroke-width="1.4" stroke-dasharray="1.6 1.6"/><path d="M4 21.5h16M4 20v3M20 20v3" stroke-width="1.6"/>',
  par: '<circle cx="18" cy="5" r="3" fill="currentColor" fill-opacity=".22"/><circle cx="6" cy="12" r="3" fill="currentColor" fill-opacity=".22"/><circle cx="18" cy="19" r="3" fill="currentColor" fill-opacity=".22"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  jeu: '<rect x="3.5" y="2.5" width="11.4" height="16" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M7 7h5M7 10h3.5"/><circle cx="15.5" cy="14.5" r="4.2" fill="#192b24"/><circle cx="15.5" cy="14.5" r="4.2" fill="currentColor" fill-opacity=".22"/><path d="M18.5 17.5l3 3"/>'
};
const introIco = k => `<span class="in-ic" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${INTRO_ICO[k]}</svg></span>`;
// Rien de coché d'avance (17/12/2026, test avec 6 profils : Pokémon coché d'office envoyait le joueur One Piece sur
// l'accueil Pokémon). Sport n'est plus proposé ici tant qu'il n'a pas de base de cartes.
let wPremier = '';
const wChoisis = () => Array.isArray(S.jeux) ? S.jeux : [];
function welcomeGames() {
  const g = wChoisis();
  return `<div class="in-jeux" role="group" aria-label="${esc(tr('Tes jeux'))}">${Object.entries(GAMES).filter(([k]) => k !== 'sport' || g.includes(k)).map(([k, x]) => { const on = g.includes(k); return `<button class="in-jeu${on ? ' on' : ''}" data-act="wjeu" data-v="${k}" aria-pressed="${on}"><span class="in-coche" aria-hidden="true">${on ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><path d="M5 12l5 5 9-10"/></svg>' : ''}</span>${esc(x.name)}</button>`; }).join('')}</div>`;
}
let wPrefetch = '';
function toggleWelcomeGame(k) {
  if (!GAMES[k]) return;
  const j = new Set(wChoisis());
  if (j.has(k)) j.delete(k); else j.add(k);
  if (!j.has(wPremier)) wPremier = j.has(k) ? k : (Object.keys(GAMES).find(x => j.has(x)) || '');
  if (j.size) S.jeux = Object.keys(GAMES).filter(x => j.has(x)); else delete S.jeux;
  saveS();
  // Le jeu affiché n'est pas le premier choisi : on le télécharge déjà, sans bloquer l'écran
  if (DB && wPremier && wPremier !== GAME && wPrefetch !== wPremier && !GAME_MEM.has(wPremier)) { wPrefetch = wPremier; fetchGame(wPrefetch).catch(() => {}).finally(() => { wPrefetch = ''; }); }
  DB ? render() : introDraw();
}
// Bienvenue dessinée sans attendre les cartes (première ouverture)
function introDraw() { app.innerHTML = viewWelcome(); introFit(); app.dataset.r = 'bienvenue'; }
function viewWelcome() {
  // Dernier écran (14/12/2026, arrivee.js) : « Ta collection est déjà dans une autre appli ? »
  // Deux écrans (17/12/2026) : Bienvenue, Tes jeux, puis l'accueil. Les préférés se règlent sur l'accueil, l'import dans Ma collection.
  const arr = null, games = [], total = 2, step = Math.min(introStep, total - 1), ecArr = false;
  const pts = `<div class="in-points" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i === step ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const last = step === total - 1, btn = ecArr ? arr.boutonsIntro() : `<button class="btn primary in-btn" data-act="${last ? 'wdone' : 'inext'}">${tr(last ? 'C\'est parti' : 'Suivant')}</button>`;
  let haut, corps;
  if (step === 0) {
    haut = `<div class="title" style="margin:0">${logo(26)}</div>${acctReady() ? `<button class="in-lien" data-act="wconnect">${icon('user', 16)}${tr('Me connecter')}</button>` : ''}`;
    corps = `<h1 class="in-h">${F('Bienvenue sur {0}', '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>')}</h1>
    <p class="in-sub">${tr('Ici, tu peux :')}</p>
    <div class="in-liste">
      <div class="in-li">${introIco('col')}<div><b>${tr('Gérer ta collection')}</b><span>${tr('Tes cartes et leur valeur, au même endroit')}</span></div></div>
      <div class="in-li">${introIco('mes')}<div><b>${tr('Mesurer tes cartes')}</b><span>${tr('Centrage et état, si tu le souhaites')}</span></div></div>
      <div class="in-li">${introIco('par')}<div><b>${tr('Les partager')}</b><span>${tr('Ta salle, tes analyses, tes plus belles pièces')}</span></div></div>
      <div class="in-li">${introIco('jeu')}<div><b>${tr('En savoir plus sur ton jeu')}</b><span>${tr('Sorties, illustrateurs, erreurs d’impression')}</span></div></div>
    </div>`;
  } else {
    haut = `<button class="in-lien in-retour" data-act="iback" aria-label="${esc(tr('Retour'))}">${icon('back', 22)}</button><button class="in-lien" data-act="wdone">${tr('Passer')}</button>`;
    corps = ecArr ? arr.etapeIntro() : step === 1 ? `<h1 class="in-h">${esc(tr('Tes jeux ?')).replace(/ ([?!:])/g, '&nbsp;$1')}</h1><p class="in-sub">${tr('Un ou plusieurs.')}</p>${welcomeGames()}`
      : (window.CallItRevenus && CallItRevenus.intro ? CallItRevenus.intro(games[step - 2]) : '');
  }
  return `<div class="intro"><div class="in-fond" aria-hidden="true" style="${INTRO_ANIM === 'B' ? `transform:scale(${(1 + .1 * step).toFixed(2)})` : ''}"></div><div class="in-ecran">
  <div class="in-haut">${haut}</div><div class="in-corps${step > 1 ? ' in-corps-haut' : ''}">${corps}</div><div class="in-bas">${btn}${pts}</div></div></div>`;
}

// Cœur des envies : petit écrasement puis rebond quand la carte entre dans les envies (16/12/2026, règles d'animation)
function coeurPop(k) {
  setTimeout(() => { if (!wished(k)) return; document.querySelectorAll('[data-act="heart"]').forEach(x => {
    if (x.dataset.key !== k) return; x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop');
    setTimeout(() => x.classList.remove('pop'), 450); }); }, 0);
}
function myGamesPanel() {
  const g = myGames();
  return `<div class="pad"><div class="mj" role="group" aria-label="Mes jeux">${shownGames().map(([k, x]) => { const on = g.includes(k); return `<button class="chip${on ? ' on' : ''}" data-act="monjeu" data-v="${k}" aria-pressed="${on}">${on ? VT_CHECK : ''}${esc(x.name)}</button>`; }).join('')}</div></div>`;
}
/* Accueil Galerie : l'artiste de la semaine, avec ses vraies cartes */
function weekNo() { const d = new Date(); const j = new Date(d.getFullYear(), 0, 1); return Math.floor((d - j) / 6048e5) + d.getFullYear() * 53; }
let artistsCache = null;
function topArtists() {
  if (artistsCache) return artistsCache;
  const cnt = new Map();
  for (const c of CARDS) if (c.i != null && c.set.reg === 'en') cnt.set(c.i, (cnt.get(c.i) || 0) + 1);
  artistsCache = [...cnt].filter(([i, n]) => n >= 60 && !/^(none|unknown|n\/a)$/i.test(DB.ills[i])).sort((a, b) => b[1] - a[1]).map(([i, n]) => ({ i, n, name: DB.ills[i] }));
  return artistsCache;
}
// Jeux sans illustrateurs connus : les cartes les plus chères à la place de l'artiste de la semaine
function newestSetBlock() {
  const ix = DB.sets.map((st, i) => [st, i]).filter(([st]) => st.date && st.date <= new Date().toISOString().slice(0, 10) && st.count >= 20)
    .sort((x, y) => y[0].date.localeCompare(x[0].date));
  for (const [st, i] of ix.slice(0, 5)) {
    const cs = CARDS.filter(c => c.s === i && hasImg(c) && !isHidden(c)).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 10);
    if (cs.length < 4) continue;
    return `<div class="sect"><div class="small eyebrow">Nouveauté · ${fdate(st.date)}</div><h2 style="font-family:var(--serif);font-weight:500;font-size:var(--t-xl);line-height:1.05;margin:4px 0 0">${esc(setName(st))}</h2><div class="sub" style="margin-top:4px">les cartes phares · <a href="#/recherche?set=${i}">tout le set</a></div></div>
  <div class="hrow hero" style="padding-top:14px;padding-bottom:18px">${cs.map(c => tile(c, { big: true, eager: true, meta: eurC(price(c)) })).join('')}</div>`;
  }
  return '';
}
function topCardsBlock() {
  const top = CARDS.filter(c => c.p && price(c) > 0 && hasImg(c)).sort((x, y) => price(y) - price(x)).slice(0, 10);
  return `<div class="sect"><div class="small eyebrow">${esc(GI.name)}</div><h2 style="font-family:var(--serif);font-weight:500;font-size:var(--t-xl);line-height:1.05;margin:4px 0 0">Les cartes les plus chères</h2><div class="sub" style="margin-top:4px">cote ${esc(SRC())}</div></div>
  <div class="hrow hero" style="padding-top:14px;padding-bottom:18px">${top.map(c => tile(c, { big: true, eager: true, meta: setName(c.set) + ' · ' + eurC(price(c)) })).join('')}</div>`;
}
// Installer CallIt! comme une appli (Android : bouton du navigateur ; iPhone : Partager → Sur l'écran d'accueil)
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!location.hash || location.hash === '#/') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; render(); });
const isInstalled = () => window.CallItNatif || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
function installLink() {
  // Seulement sur téléphone ou tablette : sur ordinateur, le site s'utilise dans le navigateur (Chrome garde son icône d'installation dans la barre d'adresse)
  if (isInstalled() || (!installEvt && !isIos()) || !matchMedia('(pointer:coarse)').matches) return '';
  return `<button type="button" class="ctr-homelink" data-act="install">${icon('download', 16)}<b>${F('Installer l’appli')}</b><span>${F('sur ton écran d’accueil, gratuit')}</span></button>`;
}
function homeTop() {
  return `<div class="home-head"><div class="top home-top"><a class="title" href="#/" style="text-decoration:none;color:inherit" aria-label="CallIt!, accueil">${logo(32)}</a><div class="row" style="gap:8px"><a class="iconbtn" href="#/salles/moi" aria-label="Mon profil">${icon('user')}</a></div></div>
  <div class="pad" style="padding-top:10px"><label for="homeq" class="sr">Chercher une carte</label><div class="searchrow"><input id="homeq" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="${PKM || GAME === 'mtg' ? 'Carte, set ou artiste…' : 'Carte ou set…'}"></div>${installLink()}${homeRow()}${scanDay()}${window.CallItDepart ? CallItDepart.bloc({ accueil: true }) : ''}${homeTuiles()}${window.CallItSalles && CallItSalles.accueil ? CallItSalles.accueil() : ''}</div></div>`;
}
/* « Scanne ta carte » sur l'accueil (30/11/2026, demande de Jérémie) : un grand bouton sur la nébuleuse de l'Analyse,
   avec la carte du jour dans un viseur. La carte du jour : la même pour tout le monde, elle change à minuit ; jamais une carte
   du Top 5. Pokémon : seulement des Pokémon célèbres (pas de Dresseur ni d'Énergie : ils n'ont pas de n° de Pokédex).
   La nébuleuse et la fenêtre de la première visite sont dans accueil-scan.js. */
const SCAN_STARS = [6, 25, 94, 150, 151, 133, 197, 196, 249, 250, 384, 143, 448, 445, 130, 149, 9, 3, 282, 359, 491, 487];
let scanDayMemo = null;
function scanDayCard() {
  const jour = new Date().toDateString(), id = GAME + '|' + jour;
  if (scanDayMemo && scanDayMemo.id === id) return scanDayMemo.c;
  let top = new Set(); try { top = new Set(movers().up.slice(0, 12).map(([c]) => c.key)); } catch (e) {}
  // Pas de carte en plusieurs morceaux (V-UNION, LÉGENDE) : seule, son dessin paraît coupé (Mewtwo V-UNION du 07/12/2026)
  const morceau = c => /V-UNION|\bLEGEND\b/i.test((c.n && c.n.en) || '');
  const ok = c => !top.has(c.key) && c.set.reg === 'en' && hasImg(c) && price(c) >= (PKM ? 5 : 10) && !morceau(c);
  let list = PKM ? CARDS.filter(c => c.dex && SCAN_STARS.includes(c.dex) && ok(c)) : CARDS.filter(ok);
  if (!PKM) list = list.sort((a, b) => price(b) - price(a)).slice(0, 300);
  list = list.sort((a, b) => a.key < b.key ? -1 : 1);
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = list.length ? list[h % list.length] : null;
  scanDayMemo = { id, c }; return c;
}
function scanDay() {
  if (SPORT_ON) return '';
  if (!CARDS.length) return '<div class="sk sk-scd" aria-hidden="true"></div>'; // place gardée pendant le chargement
  const c = scanDayCard();
  // Carte du jour (12/12/2026, Jérémie : « des fois y en a des belles ») : on la touche, elle s'agrandit et propose sa fiche
  // (accueil-scan.js) ; un petit cœur à côté l'ajoute à mes envies. Le cœur est hors du grand bouton (pas de bouton dans un lien).
  const nm = c ? heartBtn(c.key).replace('class="heart', 'class="heart scd-heart') : '';
  return `<div class="scd-box"><a class="scd" href="#/scanner" data-scneuf aria-label="${esc(tr('Scanne ta carte'))}"><div class="t5-st scd-st"><div class="aa-bg" aria-hidden="true"></div>
    ${c ? `<div class="scd-cw" aria-hidden="true" data-key="${esc(c.key)}" data-nm="${esc(cardName(c))}" data-set="${esc(setName(c.set) + ' · ' + numLabel(c))}">${cimg(c, { big: true, eager: true })}<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i><span class="scd-ln"></span></div>` : ''}
    <div class="scd-tx"><b>${tr('Scanne ta carte')}</b><span>${tr('et rejoins les Graders')}</span></div>
    <span class="scd-act"><span class="scd-go">${icon('camera', 18)}${tr('Scanner')}</span><small class="scd-free">${tr('Gratuit, sans compte.')}</small></span>
    <ul class="scd-lst" aria-hidden="true">${['Cote', 'État', 'Centrage', 'À grader ?'].map(t => `<li>${tr(t)}</li>`).join('')}</ul></div></a>${nm}</div>`;
}
// Sous la recherche : le Mode Live à gauche, mes jeux à droite (seulement s'il y en a plusieurs)
// Tuiles « Tout CallIt! » (29/11/2026, choix de Jérémie) : les fonctions du menu ☰ visibles sur l'accueil, masquables.
// Dessinées par voyage.js (mêmes logos que le menu) ; tant qu'il n'est pas chargé, un bloc gris garde leur place.
const tuilesOn = () => S.tuiles !== false;
function homeTuiles() {
  if (!tuilesOn()) return '';
  return top5Place() + (window.CallItTuiles ? window.CallItTuiles() : '<div class="sk sk-tuiles" aria-hidden="true"></div>');
}
// La place du Top 5 est gardée dès le premier dessin (17/12/2026 : il arrivait 2 s après et poussait tout de 444 px).
// Même règle que accueil-top5.js : au moins 3 cartes en hausse (Pokémon dès 10 €, autres jeux 20 €).
function top5Place() {
  try { if (movers().up.filter(([c]) => (!PKM || c.dex) && price(c) >= (PKM ? 10 : 20)).length < 3) return ''; } catch (e) { return ''; }
  return `<section class="t5 t5-place" aria-hidden="true"><h2 class="h2">${esc(tr('En hausse ce mois-ci'))}</h2><div class="t5-st sk"></div></section>`;
}
function homeRow() {
  const g = myGames();
  // Le bouton Mode Live reste ici, tuiles ou non : il se voyait moins bien en tuile (Jérémie, 29/11/2026)
  const live = '<a class="btn lv-btn" href="#/live"><span class="lv-dot" aria-hidden="true"></span>Mode Live</a>';
  const games = g.length > 1 ? `<div class="face home-games" role="group" aria-label="Mes jeux">${g.map(k => `<button data-act="gamechip" data-v="${k}" aria-pressed="${k === GAME}">${esc(GAMES[k].name)}</button>`).join('')}</div>` : '';
  // « Devenir testeur » à droite du Mode Live (01/12/2026, Jérémie : inscription « plus simple et accessible »), seulement
  // s'il n'y a pas le choix des jeux à cet endroit
  const test = !games && testerPromo() ? `<a class="home-test" href="#/testeur">${phoneIc()}<span>Devenir testeur de l’appli</span></a>` : '';
  // Mode Live est dans le menu (17/12/2026, test avec 6 profils) : la rangée n'existe que s'il y a quelque chose à y mettre
  return games || test ? `<div class="home-row">${games}${test}</div>` : '';
}
// Forme de l'accueil pendant le chargement des cartes (première visite, ou nouvelle version de l'appli) : les vrais boutons
// du haut, le jeu choisi avec son petit cercle qui tourne, et des blocs gris à la place du contenu. Rien de cliquable ne
// change de place quand les cartes arrivent.
function homeSkeleton() {
  const tiles = n => `<div class="sk-row">${'<div class="sk sk-tile"></div>'.repeat(n)}</div>`;
  // Place du bouton ☰ (ajouté par voyage.js une fois les cartes là) : gardée dès maintenant pour que rien ne bouge
  const menu = '<span class="iconbtn dw-btn sk-menu" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></span>';
  let top = homeTop().replace(/(data-act="gamechip" data-v="[a-z]+" aria-pressed="true")/, '$1 class="busy"');
  top = document.body.classList.contains('dw-right') ? top.replace('</div></div>\n', '</div>' + menu + '</div>\n') : top.replace('<div class="top home-top">', '<div class="top home-top">' + menu);
  // Mode Live est déjà dans la rangée du haut (homeRow) ; la vitrine garde sa place si j'ai des cartes
  const first = G() && collection.length ? `<div class="pad vt-pad"><div class="sk sk-vt${(S.vitrine || {}).infos ? '' : ' sans'}"></div></div>` : '<div class="pad" style="padding-top:16px"><div class="sk sk-card"></div></div>';
  return `<div class="sk-page" aria-busy="true">${top}
  ${first}
  <div class="pad" style="padding-top:22px"><div class="sk sk-title"></div><div class="sk sk-card"></div></div>
  <div class="pad" style="padding-top:22px"><div class="sk sk-title"></div>${tiles(6)}</div>
  <p class="sr" role="status">${esc(F('Chargement des cartes {0}…', GI.name))}</p></div>${tabs('')}`;
}
function newcomerBlock() {
  if (collection.length || sealedCol.length || me || tuilesOn()) return ''; // les tuiles disent déjà ce que fait CallIt!
  // Déjà vu sur l'écran de bienvenue : ici, une seule ligne repliée qu'on ouvre si besoin
  return `<div class="pad" style="padding-top:14px"><details class="panel authguide newcomer"><summary>${icon('info', 20)}<span><b>${F('C\'est quoi, {0} ?', '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>')}</b></span></summary><div class="stack" style="gap:10px;margin-top:12px"><div class="small" style="font-size:var(--t-m)">Un outil gratuit pour savoir ce que valent tes cartes, repérer les bonnes affaires et suivre ta collection. On ne vend rien et on n'achète rien à ta place.</div>${pitchList()}</div></details></div>`;
}
function startCta() {
  return `<a class="panel cta" href="#/recherche" data-act="gosearch"><div style="flex:1"><b style="font-size:var(--t-m)">Ajoute ta première carte</b><div class="small" style="margin-top:3px">Cherche-la, puis « Ajouter à ma collection ».</div></div><span class="cta-plus">+</span></a>`;
}
/* ---------- Accueil Galerie : ma vitrine (modèle d'écran du 27/11/2026) ----------
   Mes 3 plus belles cartes encadrées au mur, un néon au-dessus (mêmes néons et écritures que la salle 3D).
   Par défaut les 3 plus chères ; le crayon ouvre « Ma vitrine » : les cartes, le néon, les cadres (9 formes, 6 matières, réglables
   ensemble ou un par un, le cadre néon de la couleur qu'on veut) et le mur (7 revêtements, 7 couleurs). La valeur de la collection
   et son évolution sur 30 jours ne s'affichent dessous que si on le demande (Jérémie, 27/11 : « ça peut ruiner un peu la beauté »). */
const VT_MURS = { vert: ['#2d4239', 'Vert sapin'], nuit: ['#262c3b', 'Bleu nuit'], ardoise: ['#3a3f47', 'Ardoise'], taupe: ['#4b4540', 'Taupe'], terracotta: ['#5a3a30', 'Terracotta'], bordeaux: ['#4a2328', 'Bordeaux'], creme: ['#cfc6b6', 'Crème'] };
const VT_NEONS = { rose: ['#ff2a8a', 'Rose'], bleu: ['#22b4ff', 'Bleu'], violet: ['#9b5cff', 'Violet'], ambre: ['#ffb347', 'Ambre'], vert: ['#2dff9a', 'Vert'], rouge: ['#ff3a2e', 'Rouge'], blanc: ['#fff1dc', 'Blanc'] };
const VT_ECRITURES = ['script', 'baton', 'manuscrite'];
// Effet du néon : une couleur (uni), une couleur par lettre (mosaïque), couleurs qui glissent de lettre en lettre (vague), tout le néon qui change doucement (fondu)
const VT_EFFETS = [['uni', 'Uni'], ['mosaique', 'Mosaïque'], ['vague', 'Vague'], ['fondu', 'Fondu']];
// Cadres : la forme, puis les matières qu'elle accepte (la première par défaut). Plexi, toploader, slab et néon n'en ont pas.
const VT_MATIERES = { noyer: 'Noyer', chene: 'Chêne', noir: 'Noir', blanc: 'Blanc', dore: 'Doré', argent: 'Argent' };
const VT_BOIS = Object.keys(VT_MATIERES);
const VT_CADRES = { classique: ['Classique', VT_BOIS], arche: ['Arche', VT_BOIS], ovale: ['Médaillon', VT_BOIS], octogone: ['Octogone', VT_BOIS], baroque: ['Baroque', ['dore', 'argent', 'noir', 'blanc']], plexi: ['Plexi', []], toploader: ['Toploader', []], slab: ['Slab', []], neon: ['Néon', []] };
// Murs : le revêtement ; la couleur du mur sert à tous, sauf au béton et au marbre
const VT_FONDS = { peinture: 'Peinture', briques: 'Briques', beton: 'Béton', lambris: 'Lambris', velours: 'Velours', papier: 'Papier peint', marbre: 'Marbre' };
const vtTeinte = f => f !== 'beton' && f !== 'marbre';
/* Vitrine en rendu réaliste (18/12/2026, Jérémie : « un vrai rendu réaliste », « en vraie matière », « proposer d'autres décors et
   cadres », « tout blanc classique ») : le mur et les cadres sont calculés en 3D sur l'appareil (vitrine/3d/rendu.js, three.js), une
   seule fois par réglage, puis l'image est gardée (Cache Storage). Textures et cadres scannés : Poly Haven (CC0).
   Chaque mur propose son cadre assorti (« les cadres ne vont pas très bien avec les matières ») ; on peut en changer ensuite.
   css = le dessin d'avant (revêtement, couleur), montré pendant le calcul et sur les appareils sans 3D. */
const V3D_MURS = {
  briques: { n: 'Briques rouges', tex: 'red_brick_03', rep: 2.6, teinte: '#b9a99b', cadre: 'sculpte', css: ['briques', 'terracotta'] },
  anciennes: { n: 'Briques anciennes', tex: 'brick_wall_001', rep: 2.4, teinte: '#cfc2b5', cadre: 'noyer', css: ['briques', 'taupe'] },
  peintes: { n: 'Briques peintes', tex: 'painted_brick', rep: 2.2, teinte: '#f4f1ec', expo: 1.1, cadre: 'blanc', css: ['briques', 'ardoise'] },
  blanc: { n: 'Blanc', uni: 1, teinte: '#f2efe9', expo: 1.45, cadre: 'blanc', css: ['peinture', 'creme'] },
  creme: { n: 'Crème', uni: 1, teinte: '#e4dccd', expo: 1.3, cadre: 'blanc', css: ['peinture', 'creme'] },
  vert: { n: 'Vert sapin', uni: 1, teinte: '#3f5e50', expo: 1.3, cadre: 'sculpte', css: ['peinture', 'vert'] },
  bleu: { n: 'Bleu nuit', uni: 1, teinte: '#323f5a', expo: 1.3, cadre: 'perles', css: ['peinture', 'nuit'] },
  bordeaux: { n: 'Bordeaux', uni: 1, teinte: '#602d35', expo: 1.25, cadre: 'sculpte', css: ['peinture', 'bordeaux'] },
  'raye-creme': { n: 'Rayé crème', pap: ['#e8dfcc', '#d8c9a8'], tex: 'plastered_wall_02', rep: 1.4, ns: .35, cadre: 'perles', css: ['papier', 'creme'] },
  'raye-vert': { n: 'Rayé vert', pap: ['#2e4a3e', '#284035'], tex: 'plastered_wall_02', rep: 1.4, ns: .35, cadre: 'sculpte', css: ['papier', 'vert'] },
  platre: { n: 'Plâtre', tex: 'plastered_wall_02', rep: 1.4, teinte: '#efe6da', cadre: 'perles', css: ['peinture', 'creme'] },
  beton: { n: 'Béton', tex: 'concrete_wall_008', rep: 1.4, cadre: 'laque', css: ['beton', 'ardoise'] },
  lambris: { n: 'Lambris', tex: 'dark_paneled_wood', rep: 1.6, expo: 1.5, cadre: 'medaillon', css: ['lambris', 'taupe'] },
  marbre: { n: 'Marbre', tex: 'marble_01', rep: 1.2, cadre: 'argent', css: ['marbre', 'creme'] }
};
const V3D_CADRES = {
  sculpte: { n: 'Doré sculpté', modele: 'fancy_picture_frame_02', css: ['baroque', 'dore'] },
  argent: { n: 'Argent sculpté', modele: 'fancy_picture_frame_02', fc: '#d9dce2', css: ['baroque', 'argent'] },
  perles: { n: 'Doré à perles', modele: 'fancy_picture_frame_01', rot: 1, css: ['classique', 'dore'] },
  noyer: { n: 'Noyer', modele: 'fancy_picture_frame_01', rot: 1, fc: '#6b4428', fm: 0, fr: .55, css: ['classique', 'noyer'] },
  laque: { n: 'Laque noire', modele: 'fancy_picture_frame_01', rot: 1, fc: '#303033', fm: .15, fr: .35, pp: '#f3f0ea', css: ['classique', 'noir'] },
  blanc: { n: 'Blanc mouluré', modele: 'hanging_picture_frame_02', pp: '#f6f4ef', css: ['classique', 'blanc'] },
  medaillon: { n: 'Médaillon bois', modele: 'hanging_picture_frame_03', mb: 2, pp: '#d8cfbd', css: ['ovale', 'noyer'] }
};
// Réglages d'avant le rendu réaliste : le mur et le cadre les plus proches
const v3dMurDe = c => ({ briques: 'briques', beton: 'beton', lambris: 'lambris', marbre: 'marbre', papier: c.mur === 'vert' ? 'raye-vert' : 'raye-creme', velours: 'bordeaux' }[c.fond]
  || { vert: 'vert', nuit: 'bleu', bordeaux: 'bordeaux', creme: 'creme', terracotta: 'bordeaux', ardoise: 'bleu', taupe: 'creme' }[c.mur] || 'vert');
const v3dCadreDe = c => c.cadre === 'ovale' ? 'medaillon' : c.matiere === 'argent' ? 'argent' : c.matiere === 'blanc' ? 'blanc' : c.matiere === 'noir' ? 'laque'
  : c.matiere === 'noyer' || c.matiere === 'chene' ? (c.cadre === 'baroque' ? 'sculpte' : 'noyer') : c.cadre === 'baroque' ? 'sculpte' : 'perles';
// La 3D : seulement si l'appareil sait la faire (WebGL 2)
const V3D_OK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
// Couleurs proposées pour Mosaïque, Vague et Fondu quand on n'en a pas encore choisi
const VT_COULEURS_DEF = ['rose', 'ambre', 'vert', 'bleu', 'violet'];
// le dessin de secours suit le mur et le cadre réalistes choisis
function vtCssDe(c) { const [fd, mr] = V3D_MURS[c.decor].css, [cd, mt] = V3D_CADRES[c.cadre3d].css; c.fond = fd; c.mur = mr; c.cadre = cd; c.matiere = mt; c.cadres = c.cadres.map(f => Object.assign({}, f, { cadre: cd, matiere: mt })); }
const vtCfg = () => {
  const c = Object.assign({ mode: 'auto', cartes: [], neon: '', couleur: 'rose', ecriture: 'script', cadre: 'classique', matiere: 'noyer', fond: 'peinture', mur: 'vert', infos: false }, S.vitrine || {});
  if (VT_MATIERES[c.cadre]) { c.matiere = c.cadre; c.cadre = 'classique'; } // réglages d'avant les modèles : le cadre était une matière
  if (!VT_CADRES[c.cadre]) c.cadre = 'classique';
  if (!VT_MATIERES[c.matiere]) c.matiere = 'noyer';
  if (!VT_FONDS[c.fond]) c.fond = 'peinture';
  if (!VT_MURS[c.mur]) c.mur = 'vert';
  if (!VT_NEONS[c.couleur]) c.couleur = 'rose';
  if (!VT_ECRITURES.includes(c.ecriture)) c.ecriture = 'script';
  if (!VT_EFFETS.some(e => e[0] === c.effet)) c.effet = 'uni';
  if (!Array.isArray(c.cartes)) c.cartes = [];
  // Les 3 cadres, de gauche à droite : chacun sa forme, sa matière et, pour le cadre néon, sa couleur ('' = celle du néon du haut)
  const old = Array.isArray(c.cadres) ? c.cadres : [];
  c.cadres = [0, 1, 2].map(i => {
    const x = Object.assign({ cadre: c.cadre, matiere: c.matiere, tube: '' }, old[i] || {});
    return { cadre: VT_CADRES[x.cadre] ? x.cadre : c.cadre, matiere: VT_MATIERES[x.matiere] ? x.matiere : c.matiere, tube: VT_NEONS[x.tube] ? x.tube : '' };
  });
  c.infos = !!c.infos; // « Ma collection », sa valeur et son évolution sous la vitrine : seulement si on le demande
  const murChoisi = !!V3D_MURS[c.decor]; if (!murChoisi) c.decor = v3dMurDe(c);
  if (!V3D_CADRES[c.cadre3d]) c.cadre3d = murChoisi ? V3D_MURS[c.decor].cadre : v3dCadreDe(c);
  vtCssDe(c);
  c.couleurs = (Array.isArray(c.couleurs) ? c.couleurs : []).filter(k => VT_NEONS[k]).slice(0, 5);
  if (c.couleurs.length < 2) c.couleurs = VT_COULEURS_DEF.slice();
  return c;
};
// Mes cartes, de la plus chère à la moins chère (valeur de MON exemplaire)
const vtItems = () => collection.map(it => ({ it, c: BYKEY.get(it.key) })).filter(x => x.c).map(x => ({ ...x, v: (ownValue(x.it, x.c) || {}).u || 0 })).sort((a, b) => b.v - a.v);
// Les 3 cartes au mur, de gauche à droite : la plus chère au centre ; « Je choisis » garde l'ordre choisi et complète si besoin
function vtPicks(cfg, items) {
  if (cfg.mode === 'choix') {
    const byId = new Map(items.map(x => [x.it.id, x])), p = cfg.cartes.map(id => byId.get(id)).filter(Boolean).slice(0, 3);
    for (const x of items) { if (p.length >= 3) break; if (!p.includes(x)) p.push(x); }
    return p;
  }
  const t = items.slice(0, 3);
  return t.length < 3 ? t : [t[1], t[0], t[2]];
}
/* Le néon tient toujours en entier : si le texte est plus large que sa plaque, l'écriture rapetisse juste ce qu'il faut
   (refait quand la police arrive et quand l'écran change de largeur). */
function vtFitNeon(root) {
  const fit = () => (root || app).querySelectorAll('.vn-txt').forEach(t => {
    t.style.fontSize = '';
    for (let i = 0; i < 6 && t.scrollWidth > t.clientWidth; i++) t.style.fontSize = Math.floor(parseFloat(getComputedStyle(t).fontSize) * t.clientWidth / t.scrollWidth * 9.9) / 10 + 'px';
  });
  fit(); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(fit);
}
let vtFitT = 0; window.addEventListener('resize', () => { clearTimeout(vtFitT); vtFitT = setTimeout(() => { vtFitNeon(); if (typeof v3dMaj === 'function') v3dMaj(); }, 250); });
// Avec un effet, chaque lettre a sa case (sa couleur, son décalage) ; le « It! » de CallIt! reste toujours vert
const vtLettres = (t, cfg, d = 0) => { const cs = (cfg && cfg.couleurs) || VT_COULEURS_DEF; let j = d;
  return [...t].map((ch, i) => ch === ' ' ? ' ' : `<span class="l" style="--i:${i + d};--n:${VT_NEONS[cs[j++ % cs.length]][0]}">${esc(ch)}</span>`).join(''); };
const vtNeonHtml = cfg => {
  const fx = cfg.effet && cfg.effet !== 'uni';
  if (cfg.neon) return fx ? vtLettres(cfg.neon, cfg) : esc(cfg.neon);
  return `<span class="marque"><span class="call">${fx ? vtLettres('Call', cfg) : 'Call'}</span><span class="it">It!</span></span>`;
};
// La matière vraiment utilisée : celle choisie si ce cadre l'accepte, sinon sa première (aucune pour le plexi, le toploader, le slab et le néon)
const vtMat = (cadre, m) => { const ok = VT_CADRES[cadre][1]; return ok.includes(m) ? m : ok[0] || ''; };
const vtDeco = f => { const m = vtMat(f.cadre, f.matiere); return `m-${f.cadre}${m ? ' x-' + m : ''}`; };
const vtTube = (f, cfg) => VT_NEONS[f.tube || cfg.couleur][0];
// Un cadre (f = sa forme, sa matière, sa couleur de néon) : sur le mur c'est un lien vers la carte ;
// dans les vignettes de la feuille, un simple dessin (mini = largeur de la carte)
function vtFrame(x, f, cfg, o = {}) {
  // gradée : boîtier CallIt! avec sa note, jamais le nom de la société (17/12/2026, Jérémie)
  const it = x.it, g = it.grader ? String(it.grade == null ? '' : it.grade) : '';
  const inner = `<span class="vn-bord"><span class="vn-lab" aria-hidden="true" data-noi18n><b>${esc(cardName(x.c))}</b><i>${esc(g || numLabel(x.c))}</i></span><span class="vn-mat">${cimg(x.c, { it, lang: it.lang, eager: !o.mini })}</span></span>`;
  const cls = `vn-frame ${it.grader && !o.mini ? 'm-slab' : vtDeco(f)}${o.s ? ' s' : ''}${o.cible ? ' vn-cible' : ''}`, st = `--tube:${vtTube(f, cfg)}`;
  return o.mini ? `<span class="${cls}" style="--cw:${o.mini}px;${st}" aria-hidden="true">${inner}</span>` : `<a class="${cls}" style="${st}" href="#/carte/${encodeURIComponent(x.c.key)}">${inner}</a>`;
}
function vtFrames(picks, cfg, cible) {
  const big = picks.length === 3 ? 1 : -1;
  return picks.map((x, i) => vtFrame(x, cfg.cadres[i], cfg, { s: big >= 0 && i !== big, cible: cible === i })).join('');
}
const vtClair = (cfg, fond = cfg.fond) => vtTeinte(fond) && cfg.mur === 'creme';
const vtClass = cfg => `vt vn${V3D_OK ? ' r3d' : ''} p-${cfg.ecriture}${cfg.effet && cfg.effet !== 'uni' ? ' e-' + cfg.effet : ''} f-${cfg.fond}${vtClair(cfg) ? ' clair' : ''}${cfg.infos ? '' : ' sans-infos'}`;
const vtVars = cfg => `--mur:${VT_MURS[cfg.mur][0]};--neon:${VT_NEONS[cfg.couleur][0]}`;
// Vague et Fondu : le néon passe d'une couleur choisie à l'autre (avant : tout l'arc-en-ciel, 17/12/2026 « je pensais qu'on choisissait nous les couleurs »)
const vtFx = cfg => { if (cfg.effet !== 'vague' && cfg.effet !== 'fondu') return ''; const cs = cfg.couleurs.map(k => VT_NEONS[k][0]), n = cs.length;
  return `<style>@keyframes vn-cyc{${cs.concat(cs[0]).map((c, i) => `${(i * 100 / n).toFixed(2)}%{--n:${c}}`).join('')}}</style>`; };
let vtT0 = 0; // le néon s'allume une fois, à la première ouverture de l'accueil (l'écran peut être refait pendant ce temps)
function vitrine() {
  const items = vtItems();
  if (!items.length) return '';
  const cfg = vtCfg(), picks = vtPicks(cfg, items), p = portfolio();
  let sv = 0, sd = 0;
  if (PKM) for (const x of items) { const q = quote(x.c); if (q && q.v >= 1 && q.conf > 0 && q.dc != null) { sv += x.v; sd += x.v * q.dc; } }
  const ch = sv ? Math.round(sd / sv * 100) : null;
  const now = performance.now(); if (!vtT0) vtT0 = (window.CALLIT_PRE && window.CALLIT_PRE.apercuT) || now; const t = now - vtT0, lit = t < 1100;
  return `<section class="${vtClass(cfg)}${lit ? ' vn-on' : ''}" style="${vtVars(cfg)}${lit ? `;--vn-delay:-${Math.round(t)}ms` : ''}" aria-label="Ma vitrine">${vtFx(cfg)}
  <button class="vt-edit" data-act="vitrine" aria-label="Changer ma vitrine"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg></button>
  <div class="vn-wall"><div class="vn-neon" aria-hidden="true"><span class="vn-txt" data-noi18n>${vtNeonHtml(cfg)}</span></div><div class="vn-frames">${vtFrames(picks, cfg)}</div></div>
  <a class="vt-foot" href="#/collection"><span class="vt-sum"><b>Ma collection</b><span>${F(p.n > 1 ? '{0} cartes, {1}' : '{0} carte, {1}', p.n, moneyR(p.value))}</span></span>${ch == null || !ch ? '' : `<span class="vt-ch ${ch > 0 ? 'gain' : 'loss'}">${ch > 0 ? '+' : ''}${ch} %<span> ${F('en 30 jours')}</span></span>`}<span class="vt-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></a>
</section>`;
}
/* Rendu réaliste de la vitrine : la place des cartes et du néon est lue sur l'écran, le calcul 3D se fait une fois par réglage
   (et par taille d'écran), l'image est gardée sur l'appareil puis posée sous les cartes (devenues invisibles mais toujours touchables). */
// surSite : dans l'appli téléphone, vitrine/ n'est pas sur le téléphone, on le lit sur le site (23/12/2026, vignettes et rendu absents)
const V3D_BASE = surSite('vitrine/3d/'), V3D_CACHE = 'callit-vitrine-3d', V3D_URLS = new Map();
let v3dCharge = null, v3dEnCours = null, v3dT = 0;
const v3dScript = () => v3dCharge || (v3dCharge = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = V3D_BASE + 'rendu.js?v=1'; sc.onload = () => ok(window.CALLIT_V3D); sc.onerror = ko; document.head.appendChild(sc); }));
const v3dHash = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
// étiquette du boîtier des gradées (comme dans la salle 3D) : nom et set dans la langue de l'exemplaire, année, numéro ; noire ou dorée seulement pour un 10
function v3dGradee(x) {
  const it = x.it; if (!it.grader) return null;
  const l0 = it.lang || prefLang(x.c), l = latin(cardName(x.c, l0)) ? l0 : 'en', note = it.grade == null ? '' : String(it.grade);
  let teinte = 'blanc';
  if (parseFloat(note.replace(',', '.')) === 10) try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^callit-salle-3d.*-etiquettes$/.test(k)) { const t = (JSON.parse(localStorage.getItem(k) || '{}') || {})[it.id]; if (t) teinte = t; } } } catch (e) { /* rien */ }
  return { note, teinte, etq: { nom: cardName(x.c, l), set: setName(x.c.set, l), annee: year(x.c.set), num: numLabel(x.c) } };
}
const v3dImg = u => !u || /^(data|blob):/.test(u) ? '' : /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io|cards\.scryfall\.io)\//.test(u) || new URL(u, location.href).origin === location.origin ? u : SHARE_API + '/api/image?u=' + encodeURIComponent(u);
function v3dMaj(sec, cfg0) {
  sec = sec || app.querySelector('.vt.vn.r3d'); if (!sec || !V3D_OK) return;
  const cfg = cfg0 || vtCfg(), items = vtItems(), picks = vtPicks(cfg, items), M = V3D_MURS[cfg.decor], C = V3D_CADRES[cfg.cadre3d];
  const R = sec.getBoundingClientRect(); if (R.width < 50) return;
  const W = Math.round(R.width), H = Math.round(R.height), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cartes = [...sec.querySelectorAll('.vn-frames .vn-frame')].map((el, i) => { const ci = el.querySelector('.cimg') || el, r = ci.getBoundingClientRect(), im = ci.querySelector('img'), x = picks[i];
    return { x: Math.round(r.left - R.left), y: Math.round(r.top - R.top), w: Math.round(r.width), h: Math.round(r.height), img: v3dImg(im && (im.currentSrc || im.src)), gradee: x ? v3dGradee(x) : null }; });
  if (!cartes.length || cartes.some(c => !c.img)) return; // images pas encore choisies : on réessaiera au prochain affichage
  const t = sec.querySelector('.vn-txt'), tr = t ? t.getBoundingClientRect() : null;
  const neon = tr ? { x: Math.round(tr.left - R.left), y: Math.round(tr.top - R.top), w: Math.round(tr.width), h: Math.round(tr.height), couleurs: (cfg.effet && cfg.effet !== 'uni' ? cfg.couleurs : [cfg.couleur]).map(k => VT_NEONS[k][0]) } : null;
  const o = { w: W, h: H, dpr, base: V3D_BASE, mur: M, cadre: C, cartes, neon }, cle = 'v1-' + v3dHash(JSON.stringify(o)), url = location.origin + '/__vitrine3d/' + cle;
  const poser = u => { let im = sec.querySelector('.vn-rendu'); if (!im) { im = document.createElement('img'); im.className = 'vn-rendu'; im.alt = ''; im.decoding = 'async'; sec.prepend(im); }
    if (sec.dataset.v3d === cle && im.getAttribute('src') === u) return; sec.dataset.v3d = cle;
    im.onload = () => { if (sec.dataset.v3d === cle) sec.classList.add('v3d-ok'); }; im.src = u; if (im.complete && im.naturalWidth) im.onload(); };
  if (sec.dataset.v3d !== cle) sec.classList.remove('v3d-ok'); // réglage changé : le dessin de secours en attendant le nouveau calcul
  if (V3D_URLS.has(cle)) { poser(V3D_URLS.get(cle)); return; }
  const fin = b => { if (!b) return; const u = URL.createObjectURL(b); V3D_URLS.set(cle, u); if (sec.isConnected) poser(u); else { const s2 = app.querySelector('.vt.vn.r3d'); if (s2) v3dMaj(s2); } };
  const calcul = async () => {
    let b = null;
    try { const ca = 'caches' in window ? await caches.open(V3D_CACHE) : null, r = ca && await ca.match(url); if (r) b = await r.blob(); } catch (e) { /* pas de mémoire : on calcule */ }
    if (!b) {
      const V = await v3dScript(); if (document.fonts && document.fonts.ready) await document.fonts.ready;
      b = await V.rendre(o);
      try { if (b && 'caches' in window) { const ca = await caches.open(V3D_CACHE), ks = await ca.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 7))) await ca.delete(k); await ca.put(url, new Response(b, { headers: { 'Content-Type': 'image/webp' } })); } } catch (e) { /* appareil plein : rien de grave */ }
    }
    fin(b);
  };
  // un seul calcul à la fois ; pendant les réglages, seulement le dernier
  clearTimeout(v3dT);
  v3dT = setTimeout(() => { const go = () => { v3dEnCours = calcul().catch(() => null).finally(() => { v3dEnCours = null; }); }; if (v3dEnCours) v3dEnCours.then(() => { if (!V3D_URLS.has(cle)) go(); }); else go(); }, cfg0 ? 350 : 0);
}
// « Ça bouge » : 3 cartes du marché, en hausse ou en baisse
let bougeDir = 'up';
function bougeBlock() {
  const mv = movers(), rows = (bougeDir === 'down' ? mv.down : mv.up).slice(0, 3);
  if (!mv.up.length && !mv.down.length) return '';
  return `<div class="sect between bouge"><h2 class="h2">Ça bouge</h2><div class="face" role="group" aria-label="Sens">
${[['up', 'En hausse'], ['down', 'En baisse']].map(([k, l]) => `<button data-act="bouge" data-v="${k}" aria-pressed="${bougeDir === k}">${l}</button>`).join('')}</div></div>
  <div class="list">${rows.map(moverRow).join('') || `<div class="pad small">${F('Rien de notable aujourd’hui.')}</div>`}</div>`;
}
// « Ma vitrine » (le crayon) : 4 onglets, les cartes (et la valeur dessous ou non), le néon (texte, couleur, écriture),
// les cadres (les 3 ou un seul : forme, matière, couleur du cadre néon) et le mur (revêtement et couleur).
// Chaque choix se voit tout de suite au mur ; « Enregistrer ma vitrine » le garde.
const VT_CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const VT_X = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const VT_TABS = [['cartes', 'Cartes'], ['neon', 'Néon'], ['cadre', 'Cadre'], ['mur', 'Mur']];
let vtTab = 'cartes';
function openVitrine() {
  const items = vtItems(); if (!items.length) return;
  const dr = vtCfg();
  if (dr.mode !== 'choix') dr.cartes = vtPicks(dr, items).map(x => x.it.id); // point de départ de « Je choisis » : le mur actuel
  const wall = () => app.querySelector('.vt.vn');
  let cible = 'tous'; // le cadre qu'on règle : les 3 ensemble, ou un seul (0, 1, 2 de gauche à droite)
  const preview = full => {
    const v = wall(); if (!v) return;
    const ok3 = v.classList.contains('v3d-ok');
    v.className = vtClass(dr) + (ok3 ? ' v3d-ok' : ''); v.setAttribute('style', vtVars(dr)); v.querySelector('.vn-txt').innerHTML = vtNeonHtml(dr); vtFitNeon(v);
    const fx = v.querySelector(':scope > style'); if (fx) fx.remove(); const fx2 = vtFx(dr); if (fx2) v.insertAdjacentHTML('afterbegin', fx2);
    requestAnimationFrame(() => v3dMaj(v, dr));
    const fr = v.querySelector('.vn-frames'), ci = vtTab === 'cadre' ? cible : null; // le cadre réglé ressort seulement dans l'onglet Cadre
    if (full) { fr.innerHTML = vtFrames(vtPicks(dr, items), dr, ci); return; }
    fr.querySelectorAll('.vn-frame').forEach((el, i) => { const f = dr.cadres[i]; el.className = `vn-frame ${vtDeco(f)}${el.classList.contains('s') ? ' s' : ''}${ci === i ? ' vn-cible' : ''}`; el.style.setProperty('--tube', vtTube(f, dr)); });
  };
  const swap = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>';
  const radio = (k, v, on, label, inner = '') => `role="radio" aria-checked="${on}" data-vt="${k}" data-v="${v}"${label ? ` aria-label="${label}" title="${label}"` : ''}>${inner}`;
  const pane = () => {
    const picks = vtPicks(dr, items), hero = picks[1] || picks[0];
    if (vtTab === 'neon') {
      const txt = esc(dr.neon || 'CallIt!');
      return `<label class="mv-row"><b class="mv-lab">Texte</b><input class="mv-in" data-vt="neon" value="${esc(dr.neon)}" placeholder="CallIt!" maxlength="16" autocomplete="off" aria-label="Texte du néon"></label>
      ${dr.effet && dr.effet !== 'uni' ? `<div class="mv-dots mv-multi" role="group" aria-label="Couleurs du néon">${Object.entries(VT_NEONS).map(([k, [c, n]]) => { const j = dr.couleurs.indexOf(k); return `<button class="mv-dot${j >= 0 ? ' on' : ''}" style="--c:${c}" data-vt="couleurs" data-v="${k}" aria-pressed="${j >= 0}" aria-label="${F(n)}" title="${F(n)}">${j >= 0 ? `<span class="mv-ordre">${j + 1}</span>` : ''}</button>`; }).join('')}</div>`
        : `<div class="mv-dots" role="radiogroup" aria-label="Couleur du néon">${Object.entries(VT_NEONS).map(([k, [c, n]]) => `<button class="mv-dot${k === dr.couleur ? ' on' : ''}" style="--c:${c}" ${radio('couleur', k, k === dr.couleur, F(n))}</button>`).join('')}</div>`}
      <div class="face mv-pol" role="group" aria-label="Écriture du néon">${VT_ECRITURES.map(k => `<button class="mv-p-${k}" data-vt="ecriture" data-v="${k}" aria-pressed="${k === dr.ecriture}" data-noi18n>${txt}</button>`).join('')}</div>
      <div class="face mv-effets" role="group" aria-label="Effet du néon">${VT_EFFETS.map(([k, n]) => `<button data-vt="effet" data-v="${k}" aria-pressed="${k === dr.effet}">${n}</button>`).join('')}</div>`;
    }
    if (vtTab === 'cadre') {
      return `<div class="mv-ths" role="radiogroup" aria-label="Cadre">${Object.entries(V3D_CADRES).map(([k, c]) => `<button class="mv-th" ${radio('cadre3d', k, k === dr.cadre3d, '', `<span class="mv-th-v mv-th-photo"><img src="${V3D_BASE}vignettes/cadre-${k}.webp" alt="" loading="lazy"></span><span class="mv-th-t">${c.n}</span>`)}</button>`).join('')}</div>`;
    }
    if (vtTab === 'mur') { // chaque mur vient avec son cadre assorti (on peut en changer dans Cadre)
      return `<div class="mv-ths" role="radiogroup" aria-label="Mur">${Object.entries(V3D_MURS).map(([k, m]) => `<button class="mv-th" ${radio('decor', k, k === dr.decor, '', `<span class="mv-th-v mv-th-photo"><img src="${V3D_BASE}vignettes/mur-${k}.webp" alt="" loading="lazy"></span><span class="mv-th-t">${m.n}</span>`)}</button>`).join('')}</div>`;
    }
    return `<div class="face mv-mode" role="group" aria-label="Choix des cartes"><button data-vt="mode" data-v="auto" aria-pressed="${dr.mode !== 'choix'}">Les plus chères</button><button data-vt="mode" data-v="choix" aria-pressed="${dr.mode === 'choix'}">Je choisis</button></div>
      <div class="mv-slots">${picks.map((x, i) => `<button class="mv-slot" data-vt="slot" data-i="${i}" aria-label="${esc(F('Changer {0}', cardName(x.c)))}"><span class="mv-img">${cimg(x.c, { it: x.it, lang: x.it.lang })}</span><span class="mv-chg">${swap}${F('Changer')}</span></button>`).join('')}</div>
      <label class="mv-row mv-chk"><b class="mv-lab">Afficher la valeur et l’évolution</b><input type="checkbox" data-vt="infos"${dr.infos ? ' checked' : ''}></label>`;
  };
  const d = document.createElement('dialog'); d.className = 'sheet vt-sheet';
  const draw = () => {
    const sl = [...d.querySelectorAll('.mv-ths')].map(x => x.scrollLeft);
    d.innerHTML = `<div class="sheet-in">
      <div class="between"><h2 class="h2" style="margin:0">Ma vitrine</h2><button class="iconbtn" data-vt="close" aria-label="Fermer">${VT_X}</button></div>
      <div class="face mv-tabs" role="tablist" aria-label="Ma vitrine">${VT_TABS.map(([k, n]) => `<button role="tab" aria-selected="${k === vtTab}" data-vt="tab" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="mv-pane" role="tabpanel">${pane()}</div>
      <button class="btn primary big" data-vt="save">Enregistrer ma vitrine</button>
    </div>`;
    if (typeof i18nApply === 'function') i18nApply(d);
    d.querySelectorAll('.mv-ths').forEach((x, i) => { if (sl[i] != null) x.scrollLeft = sl[i]; });
  };
  // Montrer la vignette choisie au milieu de sa rangée (à l'ouverture d'un onglet)
  const center = () => d.querySelectorAll('.mv-ths').forEach(r => {
    const on = r.querySelector('[aria-checked="true"]'); if (!on) return;
    r.scrollLeft += on.getBoundingClientRect().left - r.getBoundingClientRect().left - (r.clientWidth - on.offsetWidth) / 2;
  });
  // Choisir la carte d'un cadre : toutes mes cartes, de la plus chère à la moins chère
  const pickCard = i => {
    const p = document.createElement('dialog'); p.className = 'sheet';
    const cur = vtPicks(dr, items).map(x => x.it.id);
    p.innerHTML = `<div class="sheet-in"><div class="between"><h2 class="h2" style="margin:0">Choisis une carte</h2><button class="iconbtn" data-close aria-label="Fermer">${VT_X}</button></div>
      <div class="list mv-list">${items.slice(0, 400).map(x => `<button class="line" data-id="${esc(x.it.id)}"${cur.includes(x.it.id) ? ' aria-current="true"' : ''}><span class="thumb">${cimg(x.c, { it: x.it, lang: x.it.lang })}</span><span class="mid"><b>${esc(cardName(x.c))}</b><span>${esc(setName(x.c.set))} · ${esc(numLabel(x.c))}</span></span><span class="px"><b class="num">${x.v ? money(x.v) : ''}</b></span></button>`).join('')}</div></div>`;
    document.body.appendChild(p);
    if (typeof i18nApply === 'function') i18nApply(p);
    p.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) { p.close(); return; }
      const b = e.target.closest('[data-id]'); if (!b) return;
      const ids = vtPicks(dr, items).map(x => x.it.id), id = b.dataset.id, j = ids.indexOf(id);
      if (j >= 0) ids[j] = ids[i]; // déjà au mur : les deux cartes échangent leur place
      ids[i] = id; dr.mode = 'choix'; dr.cartes = ids;
      p.close(); preview(true); draw();
    });
    p.addEventListener('close', () => p.remove());
    p.showModal();
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-vt]'); if (!b) return;
    const k = b.dataset.vt, v = b.dataset.v;
    if (k === 'close') { d.close(); return; }
    if (k === 'save') { S.vitrine = dr; saveS(); vtT0 = 0; d.close(); return; } // le néon se rallume avec les nouveaux réglages
    if (k === 'slot') { pickCard(+b.dataset.i); return; }
    if (k === 'tab') { if (vtTab !== v && VT_TABS.some(t => t[0] === v)) { vtTab = v; preview(); draw(); center(); const t = d.querySelector(`[data-vt="tab"][data-v="${v}"]`); if (t) t.focus(); } return; }
    if (k === 'cible') { cible = v === 'tous' ? 'tous' : +v; preview(); draw(); center(); const t = d.querySelector(`[data-vt="cible"][data-v="${v}"]`); if (t) t.focus(); return; }
    if (k === 'infos') { dr.infos = b.checked; preview(); return; }
    if (k === 'mode') dr.mode = v === 'choix' ? 'choix' : 'auto';
    else if (['cadre', 'matiere', 'tube'].includes(k)) { // le cadre choisi, ou les 3 ; « Tous » sert aussi de réglage par défaut
      for (const i of cible === 'tous' ? [0, 1, 2] : [cible]) dr.cadres[i][k] = v;
      if (cible === 'tous' && k !== 'tube') dr[k] = v;
    } else if (['couleur', 'ecriture', 'effet', 'fond', 'mur'].includes(k)) dr[k] = v;
    else if (k === 'decor' && V3D_MURS[v]) { dr.decor = v; dr.cadre3d = V3D_MURS[v].cadre; vtCssDe(dr); }
    else if (k === 'cadre3d' && V3D_CADRES[v]) { dr.cadre3d = v; vtCssDe(dr); }
    else if (k === 'couleurs' && VT_NEONS[v]) { // 2 à 5 couleurs, dans l'ordre touché ; toucher une couleur choisie la retire
      const j = dr.couleurs.indexOf(v);
      if (j >= 0) { if (dr.couleurs.length <= 2) { toast(F('Garde au moins 2 couleurs')); return; } dr.couleurs.splice(j, 1); }
      else { if (dr.couleurs.length >= 5) { toast(F('5 couleurs au plus')); return; } dr.couleurs.push(v); }
    }
    else return;
    preview(k === 'mode' || k === 'decor' || k === 'cadre3d'); draw();
    const f = d.querySelector(`[data-vt="${k}"][data-v="${v}"]`); if (!f) return;
    f.focus({ preventScroll: true });
    const r = f.closest('.mv-ths'); if (!r) return; // vignette coupée au bord de sa rangée : on la montre en entier
    const a = f.getBoundingClientRect(), z = r.getBoundingClientRect();
    if (a.left < z.left + 16) r.scrollLeft -= z.left + 16 - a.left; else if (a.right > z.right - 16) r.scrollLeft += a.right - z.right + 16;
  });
  d.addEventListener('input', e => {
    if (e.target.dataset.vt !== 'neon') return;
    dr.neon = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 16); preview();
    d.querySelectorAll('.mv-pol button').forEach(b => { b.textContent = dr.neon || 'CallIt!'; });
  });
  d.addEventListener('submit', e => e.preventDefault());
  d.addEventListener('close', () => { d.remove(); render(); });
  draw(); document.body.appendChild(d);
  const v = wall(); if (v) window.scrollTo({ top: Math.max(0, v.getBoundingClientRect().top + window.scrollY - 12) });
  d.showModal(); center();
}
// Mes jeux (Réglages) : un jeu de plus ou de moins ; le jeu affiché reste toujours
function toggleMyGame(k) {
  if (!GAMES[k]) return;
  if (k === GAME) { toast(F('C’est le jeu affiché : il reste dans tes jeux.')); return; }
  const j = new Set(myGames()); if (j.has(k)) j.delete(k); else j.add(k);
  S.jeux = Object.keys(GAMES).filter(x => j.has(x)); saveS(); render();
}
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act="vitrine"], [data-act="bouge"], [data-act="monjeu"]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'vitrine') openVitrine();
  else if (a === 'bouge') { if (bougeDir !== el.dataset.v) { bougeDir = el.dataset.v === 'down' ? 'down' : 'up'; render(); } }
  else if (a === 'monjeu') toggleMyGame(el.dataset.v);
});
// Petits prix de l'accueil : 12 AR/SIR tirées au hasard, un nouveau tirage à chaque ouverture de l'appli
// (le tirage reste le même pendant la visite, pour que la rangée ne change pas à chaque retour sur l'accueil)
let cheapSeed = (Math.random() * 4294967296) >>> 0, cheapMemo = null;
function cheapPick() {
  const all = CARDS.filter(c => PRESETS.petitprix.test(c) && !isHidden(c));
  const sig = GAME + '|' + all.length + '|' + userCur();
  if (cheapMemo && cheapMemo.sig === sig) return cheapMemo.list;
  let h = cheapSeed; const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = all.slice(), n = Math.min(12, a.length);
  for (let i = 0; i < n; i++) { const j = i + Math.floor(rnd() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; }
  cheapMemo = { sig, list: a.slice(0, n) }; return cheapMemo.list;
}
function viewGalerieHome() {

  const arts = topArtists(); const a = arts[weekNo() % arts.length] || { i: -1, n: 0, name: '' };
  const cards = CARDS.filter(c => c.i === a.i && c.set.reg === 'en' && (c.dex || !PKM) && !isHidden(c)).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 8);
  const explore = [...(a.n ? [['Illustrateurs', '#/illustrateurs']] : []), ...Object.entries(PRESETS).filter(() => PKM).map(([k, p]) => [p.label, '#/recherche?preset=' + k])];
  if (!PKM) DB.sets.map((st, i) => [st, i]).filter(([st]) => st.count >= 20 && st.date).sort((x, y) => y[0].date.localeCompare(x[0].date)).slice(0, 6).forEach(([st, i]) => explore.push([setName(st), '#/recherche?set=' + i]));
  const cheap = cheapPick();
  const vt = vitrine();
  const myBlock = vt ? `<div class="pad vt-pad">${vt}</div>${acctBanner(true)}${pushSuggestBanner()}${bougeBlock()}${pokeVogueBlock()}`
    : `${bougeBlock()}${pokeVogueBlock()}`;
  return `${homeTop()}
  ${vt ? '' : acctBanner() + pushSuggestBanner()}${newcomerBlock()}
  <div class="home-cols"><div class="col-a col-vt">${myBlock}
  <div class="pad stack" style="gap:8px;margin-top:18px"><div class="small eyebrow">${PKM ? 'Explorer par' : 'Explorer'}</div>
  <div class="chips scroll">${explore.map(([l, h]) => `<a class="chip" href="${h}">${esc(l)}</a>`).join('')}</div></div></div>
  <div class="col-b">${revExtra('home')}${followedBlock()}${PKM ? '' : newestSetBlock()}${a.n ? '' : topCardsBlock()}${!a.n ? '<!--' : ''}
  <div class="sect"><div class="small eyebrow">L'artiste de la semaine</div>
  <h2 style="font-family:var(--serif);font-weight:500;font-size:var(--t-xl);line-height:1.05;margin:4px 0 0">${esc(a.name)}</h2>
  <div class="sub" style="margin-top:4px">${a.n} cartes · <a href="${artistHref(a.name)}">tout voir</a></div></div>
  <div class="hrow hero" style="padding-top:14px;padding-bottom:18px">${cards.map(c => tile(c, { big: true, eager: true })).join('')}</div>${!a.n ? '-->' : ''}
  ${cheap.length ? `<div class="sect between" style="padding-top:4px"><h2 class="h2">Petits prix</h2><a class="sub" href="#/recherche?preset=petitprix">tout voir</a></div><div class="hrow" style="padding-bottom:18px">${cheap.map(c => tile(c, { meta: setName(c.set) + ' · ' + eurC(price(c)) })).join('')}</div>` : ''}
  </div></div>
  ${tabs('')}`;
}

/* Valeur de MES exemplaires : la cote, ajustée selon l'état et la langue de chacun. Une seule règle, lue aussi par le Mode Live (live.js).
   Ce sont des règles générales du marché, pas des ventes mesurées : la valeur s'affiche comme une estimation.
   État : Cardmarket donne une cote unique, surtout faite de ventes en très bon état (NM). */
const OWN_COND_K = { MT: 1, NM: 1, EX: 0.85, GD: 0.72, LP: 0.6, PL: 0.45, PO: 0.3 };
// Langue : la cote Cardmarket mélange toutes les langues. Écart habituel du marché européen par rapport à ce mélange :
// l'anglais se vend plus cher, les langues moins demandées moins cher (écart plus fort sur les cartes anciennes).
const OWN_LANG_K = { en: 1.15, de: 0.95, fr: 0.85, it: 0.8, es: 0.8, pt: 0.75, ja: 1, ko: 0.7, 'zh-tw': 0.7, 'zh-cn': 0.6, th: 0.5, id: 0.5 };
const OWN_LANG_K_OLD = { en: 1.25, de: 0.75, fr: 0.7, it: 0.6, es: 0.6, pt: 0.5 };
// Pas d'écart quand la carte n'existe que dans cette langue (sa cote ne mélange rien), quand ses langues ne sont pas connues
// (cartes hors base) ni pour les autres jeux (la règle vient du marché Pokémon)
// Holos anciennes (avant juillet 2003) : les beaux exemplaires européens sont rares, ils ne valent pas moins que la cote
// toutes langues (choix de Jérémie du 26/11/2026, après un Léviator Set de Base italien parti bien au-dessus de l'estimation).
const OWN_LANG_K_OLD_HOLO = { en: 1.25, de: 1, fr: 1, it: 1, es: 1, pt: 1 };
const ownLangK = (c, l) => (!l || !PKM || !c.langs.length || (c.langs.length === 1 && c.langs[0] === l) ? 1 : (isVintage(c) && (c.f & 1 ? OWN_LANG_K_OLD_HOLO : OWN_LANG_K_OLD)[l]) || OWN_LANG_K[l] || 1);
// Montant saisi par l'utilisateur dans une devise (prix payé, estimation) → euros
const curToEur = (v, cur) => { const r = cur && cur !== 'EUR' ? rate(cur) : null; return v == null ? null : r ? v / r : v; };
const ownPaid = it => (it.paid == null ? null : curToEur(it.paid, it.cur));
// Estimation d'UN exemplaire : { v (en euros), u (dans la devise affichée), how, base, ck, lk, holo } ou null si rien ne permet de l'estimer.
// how : 'moi' (ma propre estimation), 'paye' (gradée sans estimation : comptée au prix payé), 'cote' (la cote telle quelle), 'estim' (cote ajustée)
// u est arrondi comme une cote (395 €, 48 €, 3,30 €) : les totaux et les plus-values partent de ce montant, celui que l'on voit.
function ownValue(it, c) {
  if (it.grader) { const v = it.val > 0 ? curToEur(it.val, it.cur) : it.paid > 0 ? ownPaid(it) : null; return v == null ? null : { v, u: toUser(v), how: it.val > 0 ? 'moi' : 'paye' }; }
  const q = PKM ? (it.rev && quoteHolo(c)) || quote(c) : null, base = PKM ? (q ? q.v : null) : price(c);
  if (!(base > 0)) return null;
  const ck = OWN_COND_K[it.cond] || 1, lk = ownLangK(c, it.lang), v = base * ck * lk;
  return { v, u: PKM ? roundP(toUser(v)) : toUser(v), how: ck === 1 && lk === 1 ? 'cote' : 'estim', base, ck, lk, holo: !!(q && q.holo && it.rev) };
}
// Montant d'une ligne de la collection : sans centimes quand il tombe rond (305 €, 80 €), avec sinon (27,30 €, 1,50 €)
const ownMoney = x => { const y = Math.round(x * 100) / 100, a = Math.abs(y); return money(y, null, a >= 1000 || (a >= 10 && Number.isInteger(y)) ? 0 : 2); };

/* Accueil Marché : valeur de la collection et mouvements réels du guide Cardmarket */
// value : valeur estimée de tout ; paid : tout ce qui a été payé ; gain et base : plus-value et mise des seuls éléments dont on connaît
// le prix payé ET la valeur (sinon une carte sans prix payé compterait comme un gain entier) ; noPaid : exemplaires sans prix payé
function portfolio() {
  let value = 0, paid = 0, gain = 0, base = 0, graded = 0, n = 0, noPaid = 0;
  const add = (v, pd, q) => { if (v != null) value += v * q; if (pd != null) { paid += pd * q; if (v != null) { gain += (v - pd) * q; base += pd * q; } } };
  for (const it of collection) {
    const c = BYKEY.get(it.key); if (!c) continue;
    const q = it.qty || 1, e = ownValue(it, c); n += q;
    if (e && e.how === 'paye') graded += q;
    if (it.paid == null) noPaid += q;
    add(e ? e.u : null, toUser(ownPaid(it)), q);
  }
  for (const it of mesScelles()) { const x = SEALED ? SEALED.byId.get(it.pid) : null; add(x ? toUser(sPrice(x)) : null, toUser(ownPaid(it)), it.qty || 1); }
  return { value, paid, gain, base, graded, n, noPaid };
}
// Plus-value en clair : « +120 € · +15 % »
const gainTxt = p => `${p.gain >= 0 ? '+' : ''}${money(p.gain)}${p.base ? ' · ' + (p.gain >= 0 ? '+' : '') + Math.round(p.gain / p.base * 100) + ' %' : ''}`;
function spark() {
  const h = load(PKM ? 'history' : 'history.' + GAME, {}); const pts = Object.entries(h).filter(p => /^\d{4}-\d\d-\d\d$/.test(p[0]) && isFinite(p[1])).sort((a, b) => a[0].localeCompare(b[0]));
  if (pts.length < 2) return `<div class="small" style="padding:6px 0 0">L'historique de la valeur se construit à partir d'aujourd'hui, à chaque mise à jour des cotes.</div>`;
  // Un point par jour noté, placé à sa date (deux relevés éloignés ne sont pas dessinés côte à côte)
  const ts = pts.map(p => Date.parse(p[0])), t0 = ts[0], dt = ts[ts.length - 1] - t0 || 1;
  const vs = pts.map(p => p[1]); const mn = Math.min(...vs), mx = Math.max(...vs), w = 350, hh = 56;
  const d = vs.map((v, i) => `${((ts[i] - t0) / dt * w).toFixed(1)} ${(hh - 4 - (mx === mn ? 0.5 : (v - mn) / (mx - mn)) * (hh - 8)).toFixed(1)}`).join(' L');
  return `<svg class="spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none" role="img" aria-label="Évolution de la valeur"><path d="M${d}" fill="none" stroke="var(--gain)" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
}
function recordHistory() {
  if (!DB || !collection.length) return;
  const HK = PKM ? 'history' : 'history.' + GAME, RK = PKM ? 'histRule' : 'histRule.' + GAME; const h = load(HK, {}); const day = priceDate().slice(0, 10) || new Date().toISOString().slice(0, 10);
  let v = 0, cote = 0, avant = 0; // valeur du jour (en euros) avec la règle actuelle, puis avec les deux précédentes
  for (const it of collection) {
    const c = BYKEY.get(it.key); if (!c) continue;
    const n = it.qty || 1, e = ownValue(it, c); if (e) v += e.v * n;
    if (!it.grader) { cote += (price(c) || 0) * n; avant += ((c.p && (c.p[1] != null ? c.p[1] : c.p[0])) || 0) * n; }
  }
  // Quand la règle change, les jours déjà notés sont ramenés une fois à la nouvelle, sinon la courbe ferait une fausse marche.
  // Règle 2 (25/11/2026) : la cote CallIt! au lieu de la « tendance ». Règle 3 : la valeur de chaque exemplaire (état, langue, cartes gradées).
  const rule0 = load(RK, PKM ? 1 : 2); let rule = rule0;
  const scale = k => { if (k > 0 && isFinite(k)) for (const d of Object.keys(h)) if (d !== day) h[d] = Math.round(h[d] * k * 100) / 100; };
  if (rule < 2) { if (avant > 0) scale(cote / avant); rule = 2; }
  if (rule < 3) { if (cote > 0) scale(v / cote); rule = 3; }
  if (rule !== rule0) save(RK, rule);
  h[day] = Math.round(v * 100) / 100; save(HK, h);
}
let moversCache = null, moversAll = { up: false, down: false, top: false };
function movers() {
  if (moversCache) return moversCache;
  const en = CARDS.filter(c => c.set.reg === 'en' && hasImg(c) && price(c) > 0);
  let list;
  if (PKM) {
    // Mouvement fiable : cote à 5 € et plus, confiance bonne ou moyenne, et le dernier jour de ventes va dans le même sens que la semaine
    list = en.map(c => [c, quote(c)]).filter(([, q]) => q.v >= 5 && q.conf > 0 && q.src === 'moy' && q.dc != null && q.m[2] > 0 && (q.dc > 0 ? q.m[2] >= q.m[4] * 1.05 : q.m[2] <= q.m[4] * 0.95)).map(([c, q]) => [c, q.dc]); // la cote elle-même, pas les ventes 7 j
  } else {
    // Autres jeux : tendance proche de la moyenne 7 j, pas d'offre isolée
    list = en.filter(c => c.p[1] >= 5 && c.p[2] >= 5 && c.p[0] >= 1 && pf(c, 'avg7') > 0 && Math.abs(c.p[1] / pf(c, 'avg7') - 1) < 0.35).map(c => [c, (c.p[1] - c.p[2]) / c.p[2]]);
  }
  const evol = c => { if (PKM) { const q = quote(c); return q.conf > 0 ? q.dc : null; } return c.p[2] ? (c.p[1] - c.p[2]) / c.p[2] : 0; };
  // Les 20 plus chères en un seul passage (24/12/2026) : trier les 100 000 cartes Magic figeait un téléphone lent une demi-seconde
  const top = [];
  for (const c of en) { const v = price(c); if (top.length === 20 && !(v > top[19][1])) continue; let i = top.length; while (i && top[i - 1][1] < v) i--; top.splice(i, 0, [c, v]); if (top.length > 20) top.pop(); }
  moversCache = { up: list.filter(x => x[1] > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 20), down: list.filter(x => x[1] < -0.05 && x[1] > -0.6).sort((a, b) => a[1] - b[1]).slice(0, 20), top: top.map(([c]) => [c, evol(c)]) };
  return moversCache;
}
function moverRow([c, d]) {
  return `<a class="line" href="#/carte/${encodeURIComponent(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span></span><span class="px"><b class="num">${eurC(price(c))}</b>${d == null ? '' : `<span class="${d >= 0 ? 'gain' : 'loss'}" style="font-weight:700">${d >= 0 ? '+' : ''}${Math.round(d * 100)} % en 30 j</span>`}</span></a>`;
}
function moverList(k, title, sub) {
  const m = movers()[k], all = moversAll[k];
  if (!m.length) return '';
  return `<div class="sect between"><h2 class="h2" style="font-family:var(--sans)">${title}</h2><span class="sub">${sub}</span></div>
  <div class="list">${m.slice(0, all ? 20 : 5).map(moverRow).join('')}</div>
  <div class="pad" style="margin-top:8px"><button class="btn small" data-act="mall" data-v="${k}">${all ? 'Voir moins' : 'Voir les 20'}</button></div>`;
}
function viewMarcheHome() {
  const p = portfolio(); const I = indices();
  const myBlock = p.n ? `<div class="pad" style="padding-top:18px"><a class="sub" href="#/collection" style="text-decoration:none">Valeur de ma collection ›</a>
  <div class="num" style="font-weight:700;font-size:var(--t-prix);letter-spacing:-.03em;line-height:1.05">${moneyR(p.value)}</div>
  ${p.base ? `<div style="font-size:var(--t-m);font-weight:600" class="${p.gain >= 0 ? 'gain' : 'loss'}">${F('{0} par rapport au prix payé', gainTxt(p))}</div>` : ''}
  ${colExtra('alert')}${colExtra('spark') || spark()}</div>` : `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">Mon portefeuille</h2></div><div class="pad">${startCta()}</div>`;
  return `${homeTop()}
  ${acctBanner()}${pushSuggestBanner()}${newcomerBlock()}
  <div class="home-cols"><div class="col-a">${myBlock}
  ${PKM ? `<div class="pad" style="margin-top:16px"><a class="panel row" href="#/indices" style="text-decoration:none"><div style="flex:1"><div class="small" style="font-weight:600">Indice Vintage 100</div><div class="num" style="font-weight:700;font-size:var(--t-l)">${eur(I.vint.v)} ${pct(I.vint.ch)}</div><div class="small">Les 100 cartes vintage de référence · aussi par set et par Pokémon</div></div><span style="transform:scaleX(-1);display:flex">${icon('back')}</span></a></div>` : ''}
  <div class="pad" style="margin-top:14px"><div class="note">${SRC() === 'Cardmarket' ? F('Cotes : guide de prix public Cardmarket du {0}, toutes langues et tous états confondus.', fdate(priceDate())) : F('Cotes : {0} (États-Unis), converties en euros puis dans ta devise.', esc(SRC()))}</div></div></div>
  <div class="col-b">${revExtra('home')}
  ${PKM ? '' : newestSetBlock()}
  ${moverList('up', 'En hausse', 'sur 30 jours, cartes assez vendues')}
  ${moverList('down', 'En baisse', 'bonnes affaires possibles, sur 30 jours')}
  ${pokeMarcheBlock()}
  ${moverList('top', 'Les plus chères', 'cote ' + SRC())}
  </div></div>
  ${tabs('')}`;
}
/* Visage Joueur : decks du moment (data/meta/<jeu>.json : Limitless TCG pour Pokémon et One Piece, TopDeck.gg pour Magic, Yu-Gi-Oh! et Riftbound) */
let META = null, metaLoading = false;
const META_JEUX = new Set(['pkm', 'op', 'mtg', 'ygo', 'rb']); // jeux qui ont un fichier data/meta (pas de demande pour rien sinon)
function loadMeta() {
  if (META || metaLoading) return; const g = GAME;
  if (!META_JEUX.has(g)) { META = { decks: [] }; Promise.resolve().then(() => { if (g === GAME) render(); }); return; }
  metaLoading = true;
  fetch('data/meta/' + g + '.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (g !== GAME) return; META = j || { decks: [] }; render(); }).catch(() => { if (g !== GAME) return; META = { decks: [] }; render(); });
}
function deckCost(d) {
  let t = 0, miss = 0;
  for (const [n, , , , key] of d.list || []) { const c = key && BYKEY.get(key); const p = c && price(c); if (p) t += n * p; else miss += n; }
  return { t, miss };
}
// Parties d'un deck selon le jeu : [code, titre affiché, titre dans une liste copiée]
const DECK_PARTS = {
  pkm: [['p', 'Pokémon', 'Pokémon'], ['t', 'Dresseurs', 'Trainer'], ['e', 'Énergies', 'Energy']],
  op: [['l', 'Leader', 'Leader'], ['c', 'Personnages', 'Character'], ['v', 'Événements', 'Event'], ['s', 'Lieux', 'Stage']],
  mtg: [['m', 'Deck principal', 'Deck'], ['r', 'Réserve', 'Sideboard']],
  ygo: [['m', 'Main Deck', 'Main'], ['x', 'Extra Deck', 'Extra'], ['r', 'Side Deck', 'Side']],
  lor: [['m', 'Deck', 'Deck']],
  fab: [['m', 'Deck', 'Deck'], ['r', 'Réserve', 'Sideboard']],
  rb: [['l', 'Légende', 'Legend'], ['c', 'Champion', 'Champion'], ['m', 'Deck principal', 'Mainboard'], ['u', 'Runes', 'Runes'], ['b', 'Champs de bataille', 'Battlefields'], ['r', 'Réserve', 'Sideboard']],
  gun: [['m', 'Deck', 'Deck'], ['u', 'Ressources', 'Resource']],
  dg: [['m', 'Deck principal', 'Main'], ['e', 'Digi-Œufs', 'Egg']]
};
const deckParts = () => DECK_PARTS[GAME] || DECK_PARTS.pkm;
const deckSize = d => (d.list || []).reduce((a, x) => a + x[0], 0);
const gameDecks = () => myDecks.filter(d => (d.game || 'pkm') === GAME);
function deckCard(d) {
  if (!PKM) {
    const xs = (d.list || []).filter(x => x[4] && BYKEY.get(x[4]));
    const l = xs.find(x => x[5] === 'l'); if (l) return BYKEY.get(l[4]);
    const m = xs.filter(x => x[5] !== 'r' && x[5] !== 'x').sort((a, b) => (price(BYKEY.get(b[4])) || 0) - (price(BYKEY.get(a[4])) || 0));
    return m.length ? BYKEY.get(m[0][4]) : xs.length ? BYKEY.get(xs[0][4]) : null;
  }
  const ps = (d.list || []).filter(x => x[5] === 'p' && x[4] && BYKEY.get(x[4])).sort((a, b) => (/ ex$/i.test(b[1]) - / ex$/i.test(a[1])) || b[0] - a[0] || (price(BYKEY.get(b[4])) || 0) - (price(BYKEY.get(a[4])) || 0));
  return ps.length ? BYKEY.get(ps[0][4]) : null;
}
const metaSrc = () => (META && META.source) || 'Limitless TCG';
const metaCredit = () => `Données de tournois : <a href="${esc((META && META.sourceUrl) || 'https://play.limitlesstcg.com')}" target="_blank" rel="noopener">${esc(metaSrc())}</a>`;
/* ---------- Mes decks (mode Joueur) : gardés sur l'appareil, sauvegardés avec le compte ---------- */
let myDecks = cleanList(load('decks', []), 'deck');   // [{id, name, list: [[nb, nom, code set, numéro, clé, p|t|e]], created}]
const saveDecks = () => { save('decks', myDecks); syncSoon(); };
const PART_OF = { pokemon: 'p', 'pokémon': 'p', trainer: 't', trainers: 't', dresseur: 't', dresseurs: 't', energy: 'e', 'énergie': 'e', 'énergies': 'e', energie: 'e', energies: 'e',
  leader: 'l', character: 'c', characters: 'c', personnage: 'c', personnages: 'c', event: 'v', events: 'v', 'événement': 'v', 'événements': 'v', stage: 's', stages: 's', lieu: 's', lieux: 's',
  legend: 'l', 'légende': 'l', champion: 'c', runes: 'u', rune: 'u', battlefields: 'b', battlefield: 'b', 'champs de bataille': 'b',
  resource: 'u', resources: 'u', ressources: 'u', 'resource deck': 'u', egg: 'e', eggs: 'e', 'egg deck': 'e', 'digi eggs': 'e', 'œufs': 'e', 'digi œufs': 'e',
  deck: 'm', main: 'm', mainboard: 'm', 'main deck': 'm', 'deck principal': 'm', sideboard: 'r', side: 'r', 'side deck': 'r', 'réserve': 'r', reserve: 'r', extra: 'x', 'extra deck': 'x',
  creature: 'm', creatures: 'm', sorcery: 'm', instant: 'm', land: 'm', lands: 'm', monster: 'm', monsters: 'm', spell: 'm', spells: 'm', trap: 'm', traps: 'm' };
// Codes de sets (TWM, MEG…) appris des listes de tournoi : code + numéro → clé CallIt!
function setCodeMap() {
  const m = new Map(); if (!PKM) return m;
  for (const d of (META && META.decks) || []) for (const [, , code, num, key] of d.list || []) if (code && key) { const sid = key.split(':')[1]; if (!m.has(code.toUpperCase())) m.set(code.toUpperCase(), sid); }
  return m;
}
let NAME_IDX = null;
function cardByName(name) {
  if (!NAME_IDX) { NAME_IDX = new Map(); for (const c of CARDS) { if (c.x) continue; for (const v0 of Object.values(c.n)) for (const v of v0.includes(' // ') ? [v0, v0.split(' // ')[0]] : [v0]) { const k = v.toLowerCase(); const cur = NAME_IDX.get(k); if (!cur || ((price(c) || 1e9) < (price(cur) || 1e9) && hasImg(c))) NAME_IDX.set(k, c); } } }
  const k = String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return NAME_IDX.get(k) || NAME_IDX.get(k.replace(/^basic /, '')) || NAME_IDX.get(k.replace(/ energy$/, ' energy').replace(/^/, 'basic ')) || null;
}
let NUM_IDX = null;
function cardByNum(num) {   // One Piece : « OP15-058 » → version de base de la carte
  if (!NUM_IDX) { NUM_IDX = new Map(); for (const c of CARDS) { const b = String(c.num).split(' ')[0].toUpperCase(); if (!NUM_IDX.has(b) || String(c.num).toUpperCase() === b) NUM_IDX.set(b, c); } }
  return NUM_IDX.get(String(num).toUpperCase()) || null;
}
function parseDeckText(txt) {
  const codes = setCodeMap(), out = [], okParts = deckParts().map(x => x[0]); let part = PKM ? 'p' : GAME === 'op' ? 'c' : 'm';
  for (let line of String(txt).split(/\r?\n/)) {
    line = line.trim().replace(/^~+\s*|\s*~+$/g, ''); if (!line) continue;
    const h = /^([A-Za-zÀ-ÿ ]+?)\s*:?\s*\(?\d*\)?\s*$/.exec(line), hp = h && PART_OF[h[1].trim().toLowerCase()]; if (hp) { if (okParts.includes(hp)) part = hp; continue; }
    if (!PKM) {
      const m2 = /^(\d+)\s*x?\s*(.+?)$/.exec(line); if (!m2) continue;
      let name = m2[2].trim().replace(/\s*\([A-Z0-9]{2,6}\)\s*[\w-]+$/, ''), code = '', c = null;   // Magic Arena : « (BLB) 123 »
      const num = /(?:^|\s)([A-Z]{1,4}\d{0,2}-\d{3})$/.exec(name);
      if (GAME === 'op' && num) { c = cardByNum(num[1]); code = num[1]; name = name.slice(0, num.index).trim() || (c ? c.n.en : num[1]); }
      if (!c) c = cardByName(name);
      const p = GAME === 'op' && c && DB.types && DB.types[c.t] === 'Leader' ? 'l' : part;
      out.push([+m2[1], c && !name ? c.n.en : name, code, '', c ? c.key : null, p]);
      continue;
    }
    const m = /^(\d+)\s*x?\s+(.+?)(?:\s+([A-Z][A-Z0-9-]{1,6})\s+([A-Za-z]{0,4}\d+[a-z]?))?$/.exec(line); if (!m) continue;
    const n = +m[1], name = m[2].trim().replace(/\{([GRWLPFDM])\}/g, (s, t) => ({ G: 'Grass', R: 'Fire', W: 'Water', L: 'Lightning', P: 'Psychic', F: 'Fighting', D: 'Darkness', M: 'Metal' })[t]), code = m[3] || '', num = m[4] || '';
    let key = null;
    const sid = code && codes.get(code.toUpperCase());
    if (sid) { const c = CARDS.find(c => c.key === 'en:' + sid + ':' + num || (c.set.id === sid && c.set.reg === 'en' && c.num.replace(/^0+(?=\d)/, '') === num.replace(/^0+(?=\d)/, ''))); if (c) key = c.key; }
    if (!key) { const c = cardByName(name); if (c) key = c.key; }
    const p = /energy|énergie/i.test(name) && part === 'p' ? 'e' : part;
    out.push([n, name, code, num, key, p]);
  }
  return out;
}
const deckText = d => deckParts().map(([t, , l]) => { const xs = (d.list || []).filter(x => x[5] === t); return xs.length ? `${l}: ${xs.reduce((a, x) => a + x[0], 0)}\n` + xs.map(x => `${x[0]} ${x[1]}${x[2] ? ' ' + x[2] + (x[3] ? (GAME === 'op' ? '-' : ' ') + x[3] : '') : ''}`).join('\n') : ''; }).filter(Boolean).join('\n\n');
// Exemplaires possédés d'une carte : toutes versions qui portent le même nom anglais
function ownedByName(key) {
  const c = BYKEY.get(key); if (!c) return 0; const en = (c.n.en || cardName(c)).toLowerCase();
  return collection.reduce((s, it) => { const x = BYKEY.get(it.key); return s + (x && (x.n.en || cardName(x)).toLowerCase() === en ? (it.qty || 1) : 0); }, 0);
}
function deckNeeds(d) {
  let miss = 0, cost = 0, have = 0, total = 0, noPrice = 0;
  const rows = (d.list || []).map(x => { const own = x[4] ? Math.min(x[0], ownedByName(x[4])) : 0; const need = x[0] - own; const c = x[4] && BYKEY.get(x[4]); const p = c && price(c); total += x[0]; have += own; miss += need; if (need) { if (p) cost += need * p; else noPrice += need; } return { x, own, need, c, p }; });
  return { rows, miss, cost, have, total, noPrice };
}
const DECK_EXAMPLE = {
  pkm: "Pokémon: 12&#10;4 Dreepy TWM 128&#10;4 Drakloak TWM 129&#10;&#10;Trainer: 36&#10;4 Professor's Research JTG 155&#10;&#10;Energy: 12&#10;12 Psychic Energy MEE 5",
  op: '1 Enel OP15-058&#10;4 Ohm OP15-061&#10;4 Satori OP15-066&#10;4 El Thor OP15-075',
  mtg: 'Deck&#10;4 Lightning Bolt&#10;4 Monastery Swiftspear&#10;20 Mountain&#10;&#10;Sideboard&#10;3 Duress',
  ygo: 'Main&#10;3 Ash Blossom &amp; Joyous Spring&#10;3 Maxx &quot;C&quot;&#10;&#10;Extra&#10;1 Accesscode Talker',
  lor: '4 Elsa - Snow Queen&#10;4 Stitch - Rock Star&#10;4 Be Prepared',
  fab: '1 Dorinthea Ironsong&#10;3 Steelblade Supremacy (Red)&#10;3 Driving Blade (Red)',
  rb: 'Legend&#10;1 Jinx - Loose Cannon&#10;&#10;Mainboard&#10;3 Get Excited!&#10;&#10;Runes&#10;6 Fury Rune',
  gun: '4 Gundam GD01-001&#10;4 Amuro Ray ST01-010&#10;&#10;Resource&#10;10 Resource',
  dg: 'Egg&#10;4 Koromon&#10;&#10;Main&#10;4 Agumon BT1-010&#10;4 Greymon BT1-015'
};
function viewMyDeckNew() {
  return `<div class="top">${backBtn()}<h1 class="title">Nouveau deck</h1></div>
  <form class="pad stack" data-form="newdeck" style="gap:12px">
    <label class="stack" style="gap:6px"><b>Nom du deck</b><input class="fld" name="name" maxlength="60" required placeholder="${PKM ? 'ex. Dragapult de Léo' : 'ex. Le deck de Léo'}"></label>
    <label class="stack" style="gap:6px"><b>Liste (facultatif)</b><textarea class="fld" name="list" rows="12" placeholder="${DECK_EXAMPLE[GAME] || DECK_EXAMPLE.pkm}"></textarea></label>
    <div class="small">${F(PKM ? 'Colle ta liste (Pokémon TCG Live, Limitless…) : une carte par ligne, avec le nombre devant.' : 'Colle ta liste : une carte par ligne, avec le nombre devant.')}</div>
    <button class="btn primary full" type="submit">Créer le deck</button>
  </form>${tabs('')}`;
}
function viewMyDeck(id) {
  const d = myDecks.find(x => x.id === id);
  if (!d) return `<div class="top">${backBtn()}</div>${impasse('Deck introuvable.', [['#/mondeck/nouveau', 'Créer un deck']])}${tabs('')}`;
  const k = deckNeeds(d), parts = deckParts();
  const row = ({ x: [n, name, set, num, key], own, need, c, p }) => {
    const inner = `<span class="mid"><b>${n} × ${esc(c ? cardName(c) : name)}</b><span>${esc(set || '')} ${esc(num || '')} · ${need ? `<span class="loss">${F('il en manque {0}', need)}</span>` : `<span class="gain">${F('complet')}</span>`}${own ? ' · ' + F('tu en as {0}', own) : ''}${!c ? ' · ' + F('carte non reconnue') : ''}</span></span><span class="px"><b class="num">${need && p ? eur(need * p) : need ? '—' : ''}</b><span>${p ? F('{0} pièce', eur(p)) : F('pas de cote')}</span></span>`;
    return c ? `<a class="line" href="#/carte/${encodeURIComponent(key)}"><span class="thumb">${cimg(c)}</span>${inner}</a>` : `<div class="line"><span class="thumb"></span>${inner}</div>`; };
  const editing = deckEditId === d.id;
  return `<div class="top">${backBtn()}<h1 class="title">${esc(d.name)}</h1></div>
  <div class="pad"><p class="sub" style="margin:0">${F('{0} cartes · tu en as {1}', k.total, k.have)}</p>
  <div class="num" style="font-weight:700;font-size:var(--t-prix);margin-top:12px">${k.miss ? eur(k.cost) : '✓'}</div><div class="small">${k.miss ? F(k.miss > 1 ? 'pour les {0} cartes qui te manquent' : 'pour la carte qui te manque', k.miss) + (k.noPrice ? ' · ' + F('{0} sans cote, non comptées', k.noPrice) : '') : F('Tu as toutes les cartes de ce deck.')}</div>
  ${PKM && k.total !== 60 && k.total ? `<p class="small" style="margin-top:8px">${F('Attention : la liste compte {0} cartes au lieu de 60.', k.total)}</p>` : ''}
  ${k.miss ? `<button class="btn primary full" style="margin-top:12px" data-act="mydeckwish" data-id="${esc(d.id)}">${icon('heart', 18)} ${F('Mettre les manquantes dans mes envies')}</button>` : ''}<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn small" data-act="mydeckedit" data-id="${esc(d.id)}">${F('Modifier la liste')}</button><button class="btn small" data-act="mydeckcopy" data-id="${esc(d.id)}">${F('Copier la liste')}</button><button class="btn small" data-act="mydeckdel" data-id="${esc(d.id)}">${F('Supprimer')}</button></div></div>
  ${editing ? `<form class="pad stack" data-form="editdeck" data-id="${esc(d.id)}" style="gap:10px;margin-top:8px"><label class="stack" style="gap:6px"><b>${F('Nom du deck')}</b><input class="fld" name="name" maxlength="60" required value="${esc(d.name)}"></label><label class="stack" style="gap:6px"><b>${F('Liste')}</b><textarea class="fld" name="list" rows="14" data-noi18n>${esc(deckText(d))}</textarea></label><div class="btns"><button class="btn" type="button" data-act="mydeckedit" data-id="">${F('Annuler')}</button><button class="btn primary" type="submit">${F('Enregistrer')}</button></div></form>` : ''}
  ${(d.list || []).length ? parts.map(([t, l]) => { const xs = k.rows.filter(r => r.x[5] === t); return xs.length ? `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">${l} (${xs.reduce((a, r) => a + r.x[0], 0)})</h2></div><div class="list">${xs.map(row).join('')}</div>` : ''; }).join('') : `<p class="pad small">${F('Ce deck est vide. Touche « Modifier la liste » pour coller ta liste.')}</p>`}
  <p class="pad small" style="margin-top:12px">${F('« Tu en as » compte toutes les versions de la carte dans ta collection.')}</p>${tabs('')}`;
}
let deckEditId = '';
function myDecksBlock(sansTitre) {
  const items = gameDecks().map(d => { const k = deckNeeds(d); const c = deckCard(d); return `<a class="line" href="#/mondeck/${encodeURIComponent(d.id)}"><span class="thumb">${c ? cimg(c) : ''}</span><span class="mid"><b>${esc(d.name)}</b><span>${k.total ? (k.miss ? F('il te manque {0} cartes', k.miss) : F('complet')) : F('liste vide')}</span></span><span class="px"><b class="num">${k.miss ? eur(k.cost) : ''}</b><span>${k.miss ? F('à acheter') : ''}</span></span></a>`; }).join('');
  return `<div class="sect between">${sansTitre ? '<span></span>' : `<h2 class="h2" style="font-family:var(--sans)">${F('Mes decks')}</h2>`}<a class="sub" href="#/mondeck/nouveau">${F('+ Nouveau deck')}</a></div>
  ${items ? `<div class="list">${items}</div>` : `<div class="pad"><div class="panel small">${F('Colle une liste ou copie un deck du moment : CallIt! te dit ce qui te manque et combien ça coûte.')}</div></div>`}`;
}
function copyMetaDeck(id) {
  const d = META && META.decks.find(x => x.id === id); if (!d) return;
  const nd = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: d.name, list: (d.list || []).map(x => x.slice(0, 6)), created: new Date().toISOString().slice(0, 10), from: d.id, game: GAME };
  myDecks.unshift(nd); saveDecks(); toast(F('Deck copié dans « Mes decks »')); location.hash = '#/mondeck/' + nd.id;
}
// Grille ou liste dans la recherche (11/12/2026) : ce qui restait du visage Marché, la liste, au choix de chacun
function vueSw() {
  const b = (k, l, d) => `<button type="button" data-act="vue" data-v="${k}" aria-label="${esc(F(l))}" aria-pressed="${(S.vue === 'liste') === (k === 'liste')}" class="${(S.vue === 'liste') === (k === 'liste') ? 'on' : ''}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${d}</svg></button>`;
  return `<div class="vue-sw" role="group" aria-label="${esc(F('Affichage des résultats'))}">${b('grille', 'Grille', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>')}${b('liste', 'Liste', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>')}</div>`;
}
function decksDuMoment() {
  let body;
  if (!META) { loadMeta(); body = `<div class="pad small" style="margin-top:16px">Chargement des decks du moment…</div>`; }
  else if (!META.decks || !META.decks.length) body = `<div class="pad" style="margin-top:16px"><div class="panel small">${F(PKM ? 'Pas de decks du moment pour l’instant. Reviens demain.' : 'Pas encore de decks du moment pour {0}.', esc(GI.name))}</div></div>`;
  else {
    const decks = META.decks.slice(0, 15);
    const hay = d => [d.name, ...(d.list || []).map(x => { const c = x[4] && BYKEY.get(x[4]); return (c ? cardName(c) + ' ' : '') + (x[1] || ''); })].join(' ').toLowerCase();
    body = `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">Les decks les plus joués</h2></div>
  <p class="pad small" style="margin:0 0 10px">${F(META.online !== false ? 'Format {0} · {1} tournois en ligne et {2} joueurs, du {3} au {4}. Classés par nombre de places dans le top 8.' : 'Format {0} · {1} tournois et {2} joueurs, du {3} au {4}. Classés par nombre de places dans le top 8.', esc(tr(META.format === 'STANDARD' ? 'Standard' : META.format || 'Standard')), META.tournaments, (META.players || 0).toLocaleString(LOCALE), fdate(META.from), fdate(META.to))}</p>
  <div class="pad" style="padding-top:0;padding-bottom:10px"><label for="deckq" class="sr">${F('Chercher un deck ou une carte')}</label><input id="deckq" class="search" type="search" autocomplete="off" placeholder="${F('Chercher un deck ou une carte')}"></div>
  <div class="list" id="metadecks">${decks.map((d, i) => { const c = deckCard(d), k = deckCost(d); return `<a class="line" data-hay="${esc(hay(d))}" href="#/deck/${encodeURIComponent(d.id)}"><span class="thumb">${c ? cimg(c) : ''}</span><span class="mid"><b>${i + 1}. ${esc(d.name)}</b><span>${(Math.round(d.share * 1000) / 10).toLocaleString(LOCALE)} % des joueurs · ${d.top8} top 8</span></span><span class="px"><b class="num">${k.t ? eur(k.t) : '—'}</b><span>le deck${k.miss ? ' (≈)' : ''}</span></span></a>`; }).join('')}</div>
  <p class="pad small" id="deckq-none" style="display:none">${F('Aucun deck du moment ne correspond.')}</p>
  <p class="pad small" style="margin-top:10px">${F(PKM ? 'Prix : les 60 cartes de la meilleure liste, à la cote {0} du jour.' : 'Prix : toutes les cartes de la meilleure liste, à la cote {0} du jour.', esc(SRC()))} ${metaCredit()}.</p>`;
  }
  return body;
}
function viewJoueurHome() { return `${homeTop()}${myDecksBlock()}${revExtra('home')}${decksDuMoment()}${tabs('')}`; }
// Mes decks (11/12/2026) : l'ancien accueil Joueur, rangé dans Ma collection
function viewDecks() { return `<div class="top"><h1 class="title">${F('Ma collection')}</h1></div>${gamesRow(myDecks.map(d => [d.game || 'pkm', 1]))}${colTabs('decks')}${myDecksBlock(true)}${decksDuMoment()}${tabs('collection')}`; }
function viewDeck(id) {
  if (!META) { loadMeta(); return `<div class="top">${backBtn()}</div><div class="pad small">Chargement…</div>${tabs('')}`; }
  const d = (META.decks || []).find(x => x.id === id);
  if (!d) return `<div class="top">${backBtn()}</div>${impasse('Deck introuvable.')}${tabs('')}`;
  const k = deckCost(d), parts = deckParts();
  const row = ([n, name, set, num, key]) => { const c = key && BYKEY.get(key); const p = c && price(c); const own = c && collection.filter(it => it.key === key).reduce((a, it) => a + (it.qty || 1), 0);
    const inner = `<span class="mid"><b>${n} × ${esc(c ? cardName(c) : name)}</b><span>${esc(set || '')} ${esc(num || '')}${own ? ' · tu en as ' + own : ''}</span></span><span class="px"><b class="num">${p ? eur(n * p) : '—'}</b><span>${p ? eur(p) + ' pièce' : 'pas de cote'}</span></span>`;
    return c ? `<a class="line" href="#/carte/${encodeURIComponent(key)}"><span class="thumb">${cimg(c)}</span>${inner}</a>` : `<div class="line"><span class="thumb"></span>${inner}</div>`; };
  return `<div class="top">${backBtn()}<h1 class="title">${esc(d.name)}</h1></div>
  <div class="pad"><p class="sub" style="margin:0">${(Math.round(d.share * 1000) / 10).toLocaleString(LOCALE)} % des joueurs · ${d.top8} fois dans un top 8 sur 30 jours</p>
  <div class="num" style="font-weight:700;font-size:var(--t-prix);margin-top:12px">${eur(k.t)}</div><div class="small">${F('pour les {0} cartes', deckSize(d))}${k.miss ? ' ' + (k.miss > 1 ? F('({0} cartes sans cote, non comptées)', k.miss) : F('(1 carte sans cote, non comptée)')) : ''}</div>
  ${d.best ? `<p class="small" style="margin-top:10px">${F(d.best.placing === 1 ? 'Liste : 1re place sur {1} joueurs, {2} ({3}).' : 'Liste : {0}e place sur {1} joueurs, {2} ({3}).', d.best.placing, d.best.players, esc(d.best.tournament || ''), fdate(d.best.date))}</p>` : ''}
  <div class="btns" style="margin-top:12px"><button class="btn primary" data-act="deckwish" data-id="${esc(d.id)}">${icon('heart', 18)} Mettre les cartes dans mes envies</button><button class="btn" data-act="deckcopy" data-id="${esc(d.id)}">Copier dans mes decks</button></div></div>
  ${deckHow(d)}
  ${parts.map(([t, l]) => { const xs = (d.list || []).filter(x => x[5] === t); return xs.length ? `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">${l} (${xs.reduce((a, x) => a + x[0], 0)})</h2></div><div class="list">${xs.map(row).join('')}</div>` : ''; }).join('')}
  <p class="pad small" style="margin-top:12px">${metaCredit()}. Une même carte peut exister en plusieurs versions : le prix est celui de la version jouée dans la liste.</p>${tabs('')}`;
}
/* Comment joue un deck : calculé à partir des matchs de tournoi (Limitless) et des fiches des cartes (TCGdex) */
const PTYPE = { Grass: 'Plante', Fire: 'Feu', Water: 'Eau', Lightning: 'Électrique', Psychic: 'Psy', Fighting: 'Combat', Darkness: 'Obscurité', Metal: 'Métal', Dragon: 'Dragon', Colorless: 'Incolore', Fairy: 'Fée' };
const STAGE = { Basic: 'Pokémon de base', Stage1: 'Niveau 1', Stage2: 'Niveau 2', 'MEGA': 'Méga-Évolution' };
const pctTxt = x => Math.round(x * 100).toLocaleString(LOCALE) + ' %';
const wr = r => { const n = r[0] + r[1] + r[2]; return n ? r[0] / n : null; };
function deckHow(d) {
  const cards = d.cards || [];
  if (!cards.length && !d.rec) return '';
  const lg = (typeof UI !== 'undefined' && UI) || 'fr';
  const T = c => c.t[lg] || c.t.fr || c.t.en || Object.values(c.t)[0] || { name: '', ab: [], at: [] };
  const byId = Object.fromEntries((META.decks || []).map(x => [x.id, x]));
  const main = PKM ? cards[0] : null, all = META.decks || [];
  const strong = [], weak = [], strat = [];
  // Stratégie
  if (main) {
    const evo = cards.find(c => c.stage === 'Stage2') || cards.find(c => c.stage === 'Stage1');
    const att = cards.find(c => T(c).at.some(a => a[1])) || main;
    const bestAt = T(att).at.filter(a => a[1]).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0))[0];
    if (evo && evo.stage === 'Stage2') strat.push(F('Deck à évolution : il faut installer {0} (niveau 2) au plus vite.', esc(T(evo).name)));
    else if (evo) strat.push(F('{0} évolue une seule fois : le deck s’installe en un ou deux tours.', esc(T(evo).name)));
    else strat.push(F('Ses Pokémon principaux sont des Pokémon de base : il peut attaquer dès les premiers tours.'));
    if (bestAt) strat.push(F(bestAt[3] > 1 ? 'L’attaque principale est {0} de {1} ({2} dégâts, {3} Énergies).' : bestAt[3] ? 'L’attaque principale est {0} de {1} ({2} dégâts, 1 Énergie).' : 'L’attaque principale est {0} de {1} ({2} dégâts).', esc(bestAt[0]), esc(T(att).name), esc(String(bestAt[1])), bestAt[3]));
    const abil = cards.filter(c => T(c).ab.length);
    if (abil.length) strat.push(F('Il s’appuie aussi sur {0}.', andList(abil.map(c => F('le talent {0} de {1}', esc(T(c).ab[0][0]), esc(T(c).name))))));
  }
  const en = !PKM ? 0 : (d.list || []).filter(x => x[5] === 'e').reduce((a, x) => a + x[0], 0);
  if (en && en <= 7) strat.push(F('Seulement {0} Énergies : il mise sur ses Dresseurs et ses talents.', en));
  // Points forts et faibles tirés des matchs
  const rate = d.rec && wr(d.rec);
  if (rate != null && d.rec[0] + d.rec[1] + d.rec[2] >= 30) {
    if (rate >= 0.5) strong.push(F('{0} de victoires sur {1} matchs.', pctTxt(rate), (d.rec[0] + d.rec[1] + d.rec[2]).toLocaleString(LOCALE)));
    else weak.push(F('Seulement {0} de victoires sur {1} matchs : très joué, mais pas le plus solide.', pctTxt(rate), (d.rec[0] + d.rec[1] + d.rec[2]).toLocaleString(LOCALE)));
  }
  const avgTop = all.reduce((a, x) => a + x.top8, 0) / Math.max(1, all.reduce((a, x) => a + x.n, 0));
  if (d.n >= 20 && d.top8 / d.n >= avgTop * 1.25) strong.push(F('Va souvent loin : {0} tops 8 pour {1} joueurs.', d.top8, d.n));
  const mus = Object.entries(d.mu || {}).map(([o, r]) => [o, wr(r), r[0] + r[1] + r[2]]).filter(x => x[1] != null && byId[x[0]]);
  const good = mus.filter(x => x[1] >= 0.55).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const bad = mus.filter(x => x[1] <= 0.45).sort((a, b) => a[1] - b[1]).slice(0, 3);
  const muTxt = x => F('{0} ({1} de victoires sur {2} matchs)', `<a href="#/deck/${encodeURIComponent(x[0])}">${esc(byId[x[0]].name)}</a>`, pctTxt(x[1]), x[2]);
  if (good.length) strong.push(F('Bon contre {0}.', good.map(muTxt).join(', ')));
  if (bad.length) weak.push(F('Difficile contre {0}.', bad.map(muTxt).join(', ')));
  // Points tirés des cartes
  if (main) {
    if (main.hp >= 300) strong.push(F('{0} a {1} PV : dur à mettre KO en une attaque.', esc(T(main).name), main.hp));
    if (main.stage === 'Basic') strong.push(F('Rapide : {0} est un Pokémon de base, pas besoin d’évoluer.', esc(T(main).name)));
    if (main.stage === 'Stage2') weak.push(F('Lent au départ : il cale si ses petits Pokémon tombent avant d’évoluer.'));
    if (main.prizes === 3) weak.push(F('{0} est une Méga-Évolution ex : chaque KO donne 3 cartes Récompense à l’adversaire.', esc(T(main).name)));
    else if (main.prizes === 2) weak.push(F('{0} est un Pokémon ex : chaque KO donne 2 cartes Récompense à l’adversaire.', esc(T(main).name)));
    for (const w of main.weak || []) {
      const foes = all.filter(x => x.id !== d.id && (x.cards || [])[0] && x.cards[0].types.includes(w)).slice(0, 3);
      weak.push(F(foes.length ? 'Faiblesse {0} (dégâts doublés), un type joué par {1}.' : 'Faiblesse {0} (dégâts doublés).', tr(PTYPE[w] || w), foes.map(x => `<a href="#/deck/${encodeURIComponent(x.id)}">${esc(x.name)}</a>`).join(', ')));
    }
    if (main.retreat >= 3) weak.push(F('Retraite chère ({0} Énergies) : difficile de changer de Pokémon actif.', main.retreat));
  }
  const li = xs => `<ul class="how">${xs.map(x => `<li>${x}</li>`).join('')}</ul>`;
  const fiche = c => { const t = T(c); return `<div class="how-card"><b>${c.count} × ${esc(t.name)}</b> <span class="small">${esc(STAGE[c.stage] || c.stage || '')}${c.hp ? ' · ' + c.hp + ' PV' : ''}${c.types.length ? ' · ' + c.types.map(x => PTYPE[x] || x).join(', ') : ''}</span>
    ${t.ab.map(a => `<div class="small"><b>Talent · ${esc(a[0])}</b> : ${esc(a[1] || '')}</div>`).join('')}
    ${t.at.map(a => `<div class="small"><b>${esc(a[0])}${a[1] ? ' · ' + esc(String(a[1])) : ''}</b>${a[2] ? ' : ' + esc(a[2]) : ''}</div>`).join('')}</div>`; };
  if (!strat.length && !strong.length && !weak.length && !cards.length) return '';
  return `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">${PKM ? 'Comment il joue' : F('Ses résultats')}</h2></div><div class="pad stack" style="gap:12px">
    ${strat.length ? `<div><b>Stratégie</b>${li(strat)}</div>` : ''}
    ${strong.length ? `<div><b class="gain">Points forts</b>${li(strong)}</div>` : ''}
    ${weak.length ? `<div><b class="loss">Points faibles</b>${li(weak)}</div>` : ''}
    ${cards.length ? `<details><summary><b>Les cartes clés et leurs attaques</b></summary><div class="stack" style="gap:10px;margin-top:8px">${cards.map(fiche).join('')}</div></details>` : ''}
    <div class="small">${F(META.online === false ? 'D’après {0} matchs de tournoi des 30 derniers jours ({1}), mis à jour chaque jour.' : 'D’après {0} matchs en ligne des 30 derniers jours ({1}), mis à jour chaque jour.', (META.matches || 0).toLocaleString(LOCALE), esc(metaSrc()))}</div></div>`;
}
function myDeckWish(id) {
  const d = myDecks.find(x => x.id === id); if (!d) return;
  let f = wish.folders.find(x => x.name === d.name); if (!f) { f = { id: 'f' + Date.now().toString(36), name: d.name }; wish.folders.push(f); }
  let n = 0;
  for (const r of deckNeeds(d).rows) if (r.need && r.c && !wished(r.c.key)) { wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key: r.c.key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) }); n++; }
  saveWish(); toast(n ? F(n > 1 ? '{0} cartes ajoutées au dossier « {1} »' : '{0} carte ajoutée au dossier « {1} »', n, d.name) : 'Déjà dans tes envies');
}
function deckWish(id) {
  const d = META && META.decks.find(x => x.id === id); if (!d) return;
  let f = wish.folders.find(x => x.name === d.name); if (!f) { f = { id: 'f' + Date.now().toString(36), name: d.name }; wish.folders.push(f); }
  let n = 0;
  for (const [, , , , key] of d.list || []) if (key && BYKEY.get(key) && !wished(key)) { wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) }); n++; }
  saveWish(); toast(n ? F(n > 1 ? '{0} cartes ajoutées au dossier « {1} »' : '{0} carte ajoutée au dossier « {1} »', n, d.name) : 'Déjà dans tes envies');
}
const fdate = s => `<time>${esc(fmtDate(s))}</time>`;
function fmtDate(s) { if (!s) return '—'; const d = new Date(s.slice(0, 10) + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }); }

/* Recherche */
const EX_CACHE = new Map();
function exampleCard(q) {
  if (EX_CACHE.has(q)) return EX_CACHE.get(q);
  let c = null; try { const r = searchCards(new URLSearchParams({ q })) || []; const L = [S.nameLang, 'en', 'fr'], ok = x => hasImg(x) && !isHidden(x), imgL = x => { try { return imgOrder(x, prefLang(x))[0] || ''; } catch (e) { return ''; } };
  c = L.map(l => r.find(x => ok(x) && imgL(x) === l)).find(Boolean) || r.find(ok) || r.find(hasImg) || null; } catch (e) { c = null; }
  if (IMGS) EX_CACHE.set(q, c); return c;
}
// Exemple en japonais seulement si l'appli est en japonais : ailleurs, presque personne n'a le clavier japonais
const ideesRecherche = () => !PKM ? ideesJeu() : [...(UI === 'fr' ? ['Dracaufeu', 'Pikachu', 'Psykokwak Team Rocket 65/82', 'Ectoplasma', 'Mew', 'Évoli', 'Lugia Neo', 'Beladonis', 'Lilie']
  : UI === 'de' ? ['Glurak', 'Pikachu', 'Enton Team Rocket 65/82', 'Gengar', 'Mew', 'Evoli', 'Lugia Neo', 'Lilly']
  : ['Charizard', 'Pikachu', 'Psyduck Team Rocket 65/82', 'Gengar', 'Mew', 'Eevee', 'Lugia Neo', 'Looker', 'Lillie']), ...(UI === 'ja' ? ['ピカチュウ'] : [])];
// La première ouverture de l'onglet Recherche se prépare quand l'écran est tranquille (24/12/2026) : ces exemples, cherchés un par un, puis
// la cote de chaque carte (carte la plus chère de chaque set), par tranches de 8 ms. Tout d'un coup, un téléphone lent restait figé plus d'une seconde.
let rechPrepare = false;
function preparerRecherche() {
  if (rechPrepare || !IMGS || hayAt < CARDS.length) return;
  rechPrepare = true;
  let liste = CARDS, at = 0;
  const suite = () => {
    if (CARDS !== liste) { liste = CARDS; at = 0; } // jeu changé entre-temps
    if (DB && PKM && nlEtape()) return plusTard();
    const q = DB && hayAt >= CARDS.length ? ideesRecherche().find(x => !EX_CACHE.has(x)) : null;
    if (q != null) exampleCard(q);
    else for (const fin = performance.now() + 8; at < liste.length && performance.now() < fin;) for (let k = 0; k < 128 && at < liste.length; k++) price(liste[at++]);
    if (q == null && at >= liste.length) rechPrepare = false; else plusTard();
  };
  const plusTard = () => window.requestIdleCallback ? requestIdleCallback(suite, { timeout: 400 }) : setTimeout(suite, 150);
  plusTard();
}
let shown = 60, showHidden = false, lastQueryKey = '';
function viewSearch(params) {
  const qkey = params.toString();
  if (qkey !== lastQueryKey) { shown = 60; showHidden = false; lastQueryKey = qkey; }
  const camOk = PKM || CAM_G_SRC[GAME];
  const cam = camOk ? params.get('cameo') || '' : '';
  if (!PKM && camOk && !camG()) loadCameosG(GAME).then(() => { if (location.hash.startsWith('#/recherche')) render(true); });
  const res0 = searchCards(params);
  // Rien trouvé : on corrige la faute (« dracofeu » → Dracaufeu) et on montre directement ces résultats
  const fx = res0 && !res0.length && !cam ? fuzzySearch(params, res0) : null, res = fx ? fx.res : res0;
  // Un Pokémon cherché par son nom : onglets « Psykokwak » / « Caméos » (cartes où il apparaît sans en être le sujet)
  const spDex = cam || (PKM ? querySpecies(params, res) : camOk ? querySubject(params) : '');
  if (PKM && spDex && !CAMEOS) loadCameos().then(() => { if (location.hash.startsWith('#/recherche')) render(true); });
  const camN = spDex ? (PKM ? cameoCount(spDex) : camG() ? camGCount(spDex) : 0) : 0;
  const camLabel = id => PKM ? speciesName(id) : camGName(id);
  const camSrc = PKM ? ['RotomAmiti', (CAMEOS && CAMEOS.url) || 'https://docs.google.com/spreadsheets/d/18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY/htmlview'] : CAM_G_SRC[GAME] || ['', ''];
  const camQ = v => { const u = new URLSearchParams(params); v ? u.set('cameo', v) : u.delete('cameo'); return '#/recherche?' + u; };
  // Caméos : une pastille de plus dans la ligne des filtres (plus d'onglets à part, 11/12/2026)
  const camChip = spDex && (camN || cam) ? `<a class="chip ${cam ? 'on' : ''}" href="${camQ(cam ? '' : spDex)}" aria-pressed="${!!cam}">${esc(tr('Caméos'))}${camN ? ' · ' + camN.toLocaleString(LOCALE) : ''}${cam ? ' ✕' : ''}</a>` : '';
  const camNote = cam ? `<div class="pad small cameo-note">${esc(F('{0} apparaît dans l’illustration de ces cartes, sans en être le sujet.', camLabel(cam)))} ${tr('Liste :')} <a href="${esc(camSrc[1])}" target="_blank" rel="noopener">${esc(camSrc[0])} ↗</a>${GAME === 'ygo' ? ' (CC BY-SA)' : ''}</div>` : '';
  const ex = excluded();
  const sortL = { pert: 'pertinence', 'prix-': 'prix décroissant', 'prix+': 'prix croissant', recent: 'plus récentes', ancien: 'plus anciennes' };
  const langLabel = S.excluded.length ? LANGS.filter(([c]) => !ex.has(c)).map(l => l[2]).slice(0, 6).join(', ') + (LANGS.length - ex.size > 6 ? '…' : '') : 'Toutes les langues';
  const condLabel = CONDS.find(c => c[0] === S.minCond)[1] + (S.minCond === 'PO' ? '' : ' et mieux');
  const filt = [];
  if (params.get('ill')) filt.push(['Illustrateur : ' + params.get('ill'), 'ill']);
  if (params.get('dex')) filt.push(['Pokémon n° ' + params.get('dex') + (speciesName(params.get('dex')) ? ' · ' + speciesName(params.get('dex')) : ''), 'dex']);
  if (params.get('set')) { const s = DB.sets[+params.get('set')]; if (s) filt.push(['Set : ' + setName(s), 'set']); }
  if (PRESETS[params.get('preset')]) filt.push([PRESETS[params.get('preset')].label, 'preset']);
  let body = '';
  if (cam && (PKM ? !CAMEOS : !camG())) body = `<div class="pad small" style="margin-top:16px">${tr('Chargement des caméos…')}</div>`;
  else if (!res) {
    const ideas = ideesRecherche();
    // Exemples en images (11/12/2026) : la carte la plus en vue de chaque recherche, avec son nom dessous
    body = `<div class="pad stack" style="margin-top:18px"><div class="small eyebrow">Essaie par exemple</div><div class="ex-row">${ideas.map(i => { const c = exampleCard(i); return `<a class="ex-tile" href="#/recherche?q=${encodeURIComponent(i)}">${c ? `<span class="ex-img">${cimg(c)}</span>` : ''}<span class="ex-n">${esc(i).replace(/\.(?=[^.\s]{4})/g, '.<wbr>')}</span></a>`; }).join('')}</div></div>`
    + setBrowser(params);
  } else {
    const vis = [], hid = [];
    const qn = norm((fx ? fx.q : params.get('q') || '').trim()), named = c => qn && c.langs.length === 1 && (norm(cardName(c)) === qn || norm(c.n.en || '') === qn || norm(NAME_ALIAS[c.n.en] || '') === qn);
    for (const c of res) (isHidden(c) && !named(c) ? hid : vis).push(c);
    if (S.sort === 'pert' && IMGS) { const a = vis.filter(hasImg), b = vis.filter(c => !hasImg(c)); vis.length = 0; vis.push(...a, ...b); } // cartes avec image d'abord
    const all = showHidden ? res : vis;
    const page = all.slice(0, shown);
    const hidLangs = [...new Set(hid.flatMap(c => c.langs))];
    // Un seul mot cherché et aucune carte dont un mot du nom commence par lui (« luffy » ne trouvait que Jumpluff, Baie Molletonnée…) :
    // c'est sans doute une carte d'un autre jeu
    const qm = norm((params.get('q') || '').trim()), noms = all.slice(0, 60).flatMap(c => Object.values(c.n || {})).filter(v => typeof v === 'string').map(norm);
    // le mot n'apparaît qu'au milieu d'un autre mot (« fluffy »), jamais au début d'un mot d'un nom
    const ailleurs = !fx && all.length && qm.length >= 4 && /^[a-z]+$/.test(qm) && !params.get('set') && noms.some(v => v.includes(qm)) && !noms.some(v => v.split(/[^a-z0-9]+/).some(w => w.startsWith(qm)));
    body = (fx ? fixNote(params.get('q'), fx) : '') + (ailleurs ? `<div class="pad" style="padding-top:14px"><div class="fixnote stack" role="status"><span>${F('Aucune carte {0} ne s’appelle « {1} ».', esc(GI.name), esc((params.get('q') || '').trim()))}</span>${autresJeuxRow(params.get('q'))}</div></div>` : '') + (all.length || hid.length ? `<div class="sect between" style="padding-top:16px"><b style="font-size:17px">${all.length.toLocaleString(LOCALE)} résultat${all.length > 1 ? 's' : ''}</b><div class="row" style="gap:8px;align-items:center"><label class="sub">tri : <select data-act="sort" style="border:0;background:transparent;font-weight:600">${Object.entries(sortL).map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${vueSw()}</div></div>` : '') + `
    ${S.vue !== 'liste' ? `<div class="grid">${page.map(c => tile(c, { badge: isHidden(c) ? 'exclue' : '', from: true, cm: true })).join('')}</div>` : `<div class="list results">${page.map(c => lineRow(c, isHidden(c))).join('')}</div>`}
    ${all.length > shown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="more">Voir plus (${(all.length - shown).toLocaleString(LOCALE)} restants)</button></div>` : ''}
    ${hid.length && (all.length <= shown || !all.length) ? `<div class="pad srch-hid"><span>${esc(showHidden ? F('Les {0} résultats en {1} sont affichés pour cette recherche.', hid.length, andList(langNames(hidLangs))) : F(hid.length > 1 ? '{0} résultats masqués ({1}).' : '{0} résultat masqué ({1}).', hid.length, andList(langNames(hidLangs))))}</span><button class="linkbtn small" data-act="showhidden">${showHidden ? 'Masquer' : 'Voir'}</button></div>` : ''}
    ${!all.length && !hid.length ? noResult(params.get('q')) : ''}`;
  }
  const typeTabs = !PKM ? '' : `<div class="pad" style="padding-top:12px"><div class="face" role="tablist" aria-label="Type">${[['', 'Cartes'], ['scelles', 'Scellés']].map(([k, l]) => { const q = new URLSearchParams(params); k ? q.set('t', k) : q.delete('t'); q.delete('cat'); return `<a role="tab" aria-selected="${(params.get('t') || '') === k}" class="${(params.get('t') || '') === k ? 'on' : ''}" href="#/recherche?${q}">${l}</a>`; }).join('')}</div></div>`;
  if (params.get('t') === 'scelles') return `<div class="top"><h1 class="title">Recherche</h1></div>
  ${typeTabs}<form class="pad" style="padding-top:12px" data-act="search"><label for="q" class="sr">Chercher un produit scellé</label><input id="q" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Display, ETB, booster, nom du set…" value="${esc(params.get('q') || '')}"></form>
  ${sealedResults(params)}${tabs('recherche')}`;
  return `<div class="top"><h1 class="title">${tr('Recherche')}${PKM ? '' : ' · ' + esc(GI.name)}</h1></div><div class="pad gc-row">${gameChips()}</div>
  ${typeTabs}<form class="pad srch-form" style="padding-top:12px" data-act="search"><label for="q" class="sr">Chercher une carte</label><input id="q" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Nom, set, numéro, illustrateur…" value="${esc(params.get('q') || '')}">${PKM ? scanBtn('srch-cam', '') : ''}</form>
  <div class="pad chips scroll srch-filt" style="padding-top:10px"><a class="chip" href="#/langues" title="${esc(tr('Langues'))}" aria-label="${esc(F('Langues : {0}', tr(langLabel)))}">${S.excluded.length && LANGS.filter(([c]) => !ex.has(c)).length <= 5 && LANGS.filter(([c]) => !ex.has(c)).every(([c]) => langFlag(c)) ? `<span class="fls">${LANGS.filter(([c]) => !ex.has(c)).map(([c]) => langFlag(c)).join('')}</span>` : esc(langLabel)}</a><button class="chip" data-act="cond">${esc(condLabel)}</button>${camChip}${filt.map(([l, k]) => `<button class="chip on" data-act="unfilter" data-k="${k}" aria-label="${esc(F('Retirer le filtre {0}', tr(l)))}">${esc(l)} ✕</button>`).join('')}</div>
  ${spDex && window.CallItCompteur ? `<div class="srch-cp">${window.CallItCompteur.lienRecherche(spDex)}</div>` : ''}${camNote}
  ${scanPanel()}
  ${params.get('set') && DB.sets[+params.get('set')] ? colExtra('setLink', +params.get('set')) + setIndexPanel(+params.get('set')) : ''}
  ${scanState && !scanState.reste && !params.get('q') && !params.get('set') ? '' : body}${tabs('recherche')}`;
}

// Carte d'un autre jeu cherchée dans celui-ci (17/12/2026, test avec 6 profils : « luffy » dans Pokémon) : la même recherche, un toucher plus loin
// Mots des noms de cartes de chaque jeu (data/noms-jeux.json, lu seulement quand une recherche ne trouve pas) :
// on ne propose que le ou les jeux où le nom cherché existe vraiment (« luffy » → One Piece)
let NOMS_JEUX = null, nomsJeuxLu = null;
const nomsJeux = () => nomsJeuxLu || (nomsJeuxLu = fetch('data/noms-jeux.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { NOMS_JEUX = {}; for (const g in j) NOMS_JEUX[g] = new Set(j[g].split(' ')); }));
function jeuxDuNom(q) {
  const mots = norm(q).match(/[a-z]{4,}/g); if (!mots || !NOMS_JEUX) return [];
  const l = Object.keys(GAMES).filter(k => k !== GAME && NOMS_JEUX[k] && mots.every(m => NOMS_JEUX[k].has(m)));
  return l.sort((a, b) => gameShown(b) - gameShown(a)).slice(0, 3);
}
function autresJeuxRow(q) {
  if (!NOMS_JEUX) { nomsJeux().then(() => { if (jeuxDuNom(q).length && /^#\/recherche/.test(location.hash)) render(); }); return ''; }
  const l = jeuxDuNom(q); if (!l.length) return '';
  return `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><span class="small">${F('Ailleurs :')}</span>${l.map(k => `<button type="button" class="chip" data-act="gamechip" data-v="${k}">${esc(GAMES[k].name)}</button>`).join('')}</div>`;
}
// « Tu voulais dire… ? » : ce qui a été corrigé, avec un lien pour garder la recherche corrigée et les autres pistes
function fixNote(q, fx) {
  const link = v => `<a class="chip" href="#/recherche?q=${encodeURIComponent(v)}">${esc(v)}</a>`;
  const head = fx.drop
    ? F('Aucune carte avec tous ces mots. Résultats sans « {0} » :', esc(fx.drop))
    : F('Aucune carte pour « {0} ». Tu voulais dire ?', esc(q.trim()));
  return `<div class="pad" style="padding-top:14px"><div class="fixnote stack" role="status"><span>${head}</span><div class="chips">${link(fx.q)}${fx.alts.slice(0, 3).map(link).join('')}</div>${autresJeuxRow(q)}</div></div>`;
}
// Rien du tout, même en corrigeant : jamais un cul-de-sac, on propose d'autres façons de trouver la carte
function noResult(q) {
  const ideas = PKM ? [0, 1, 3, 5].map(i => ideesRecherche()[i]) : []; // les noms dans la langue de l'appli (24/12/2026)
  return `<div class="pad" style="padding-top:14px"><div class="fixnote stack" role="status">${oupsBloc(F('Aucune carte pour « {0} ».', esc((q || '').trim())), `<span class="sub">${F('Essaie seulement le nom, le nom anglais ou le numéro écrit en bas de la carte (par exemple 65/82).')}</span>`)}
  <div class="row" style="gap:8px;flex-wrap:wrap">${PKM ? `<label class="btn small primary" for="scanfile" role="button">${icon('camera', 16)} ${F('Scanner la carte')}</label>` : ''}<a class="btn small" href="#/recherche">${F('Parcourir les sets')}</a></div>${autresJeuxRow(q)}
  ${ideas.length ? `<div class="chips">${ideas.map(i => `<a class="chip" href="#/recherche?q=${encodeURIComponent(i)}">${esc(i)}</a>`).join('')}</div>` : ''}</div></div>`;
}

/* ---------- Parcourir les cartes par années puis collections (recherche vide) ---------- */
// Logo d'une collection Pokémon : dans la langue de l'appli, sinon en anglais, sinon chez pokemontcg.io (SEAL_LOGO_ALT).
// Ces petites séries (kits du dresseur, McDonald's, galeries, énergies…) n'ont de logo nulle part : on ne le demande pas (vérifié le 22/12/2026)
const SANS_LOGO = /^(tk-|20\d\d[a-z]|miscp$|bog$|ex5\.5$|exu$|xya$|sma$|sve$|mee$|mfb$|cel25cc$|swsh4\.5sv$|30th-c$)|(tg|gg)$/;
function setLogoImg(st) {
  if (!PKM || st.reg !== 'en' || !st.serie || SANS_LOGO.test(st.id)) return '';
  // swsh3 : le logo français a un fond blanc, on prend l'anglais
  const u = l => `https://assets.tcgdex.net/${l}/${encodeURIComponent(st.serie)}/${encodeURIComponent(st.id)}/logo.webp`;
  const l = [...new Set([['fr', 'de', 'es', 'it'].includes(UI) && !(UI === 'fr' && st.id === 'swsh3') ? UI : 'en', 'en'])].map(u);
  if (SEAL_LOGO_ALT[st.id]) l.push(`https://images.pokemontcg.io/${SEAL_LOGO_ALT[st.id]}/logo.png`);
  return `<img class="seal-logo" src="${l[0]}"${l[1] ? ` data-alt="${l.slice(1).join(' ')}"` : ''} alt="" loading="lazy" decoding="async">`;
}
let SET_OPEN = null, SET_TOP = null;
// Carte la plus chère de chaque set, calculée une fois : sert d'aperçu et de repère de prix
function setTops() {
  if (SET_TOP) return SET_TOP;
  SET_TOP = new Map();
  for (const c of CARDS) { const p = price(c) || 0, t = SET_TOP.get(c.s); if (!t) SET_TOP.set(c.s, { n: 1, c, p, ci: c, cp: hasImg(c) ? p : -1 }); else { t.n++; if (p > t.p) { t.c = c; t.p = p; } if (hasImg(c) && p > t.cp) { t.ci = c; t.cp = p; } } }
  return SET_TOP;
}
/* Images des années (22/12/2026, Jérémie : « en pop, pour pas qu'il y ait une impression de lag ») : dans une année, elles
   arrivent l'une après l'autre de gauche à droite quand la ligne se voit, et non au hasard du réseau. Une image lente ne retient pas les suivantes
   plus de 0,4 s. YEAR_VU : images déjà arrivées, montrées tout de suite quand l'écran est redessiné. */
const YEAR_VU = new Set();
const YEAR_BAS = innerWidth < 700 ? 84 : 0; // au téléphone, la barre du bas cache la fin de l'écran
const yearVoir = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { yearVoir.unobserve(x.target); yearPop(x.target); } }), { rootMargin: `0px 0px -${YEAR_BAS}px 0px` });
function yearPop(ligne) {
  if (!ligne || ligne.popEnCours) return;
  const pas = () => {
    ligne.popEnCours = 0; if (!ligne.isConnected) return;
    const y = ligne.getBoundingClientRect(); if (y.top >= innerHeight - YEAR_BAS || y.bottom < 0) { yearVoir.observe(ligne); return; } // hors de l'écran : au moment où on y arrive
    const l = [...ligne.querySelectorAll('img[data-yp]:not(.vu)')], im = l.find(x => x.complete && x.naturalWidth);
    if (!im) { ligne.popAttente = 0; return; }
    const t = performance.now();
    if (im !== l[0] && t - (ligne.popAttente = ligne.popAttente || t) < 400) { ligne.popEnCours = setTimeout(pas, 60); return; }
    im.classList.add('vu', 'pop-in'); YEAR_VU.add(im.dataset.yp);
    ligne.popEnCours = setTimeout(pas, 45);
  };
  pas();
}
function setBrowser(params) {
  const ja = params.get('zone') === 'japon', tops = setTops();
  const sets = DB.sets.map((st, i) => [st, i]).filter(([st, i]) => !st.x && st.date && tops.has(i) && (st.reg === 'ja') === ja)
    .sort((a, b) => b[0].date.localeCompare(a[0].date));
  if (!sets.length) return '';
  const nJa = DB.sets.filter((st, i) => !st.x && st.reg === 'ja' && tops.has(i)).length;
  const Y = new Map(); for (const x of sets) { const y = year(x[0]); if (!Y.has(y)) Y.set(y, []); Y.get(y).push(x); }
  const years = [...Y.keys()];
  const zk = ja ? 'j' : 'i'; if (!SET_OPEN) SET_OPEN = new Set(); if (!SET_OPEN.has(zk)) { SET_OPEN.add(zk); SET_OPEN.add(zk + 'y:' + years[0]); }
  const chev = o => `<svg class="seal-chev${o ? ' on' : ''}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
  const logo = st => { const im = setLogoImg(st); return im ? `<span class="seal-sect-logo">${im}</span>` : ''; };
  // Aperçu d'une année repliée : les logos de ses collections ; sans logo (Asie, autres jeux), la carte la plus chère de chacune.
  // Seules les images entières qui tiennent sur la ligne se voient (styles.css, .year-pics).
  const pics = (k, xs) => { // promos et petites séries à part : après les vraies extensions
    const aPart = ([st]) => /p$|^fut/.test(st.id), l = [...xs].sort((a, b) => aPart(a) - aPart(b)).map(([st]) => logo(st)).filter(Boolean);
    const im = l.length ? l : xs.filter(([, i]) => hasImg(tops.get(i).ci)).slice(0, 14).map(([, i]) => `<span class="thumb set-chase">${cimg(tops.get(i).ci)}</span>`);
    const marque = (h, n) => { const id = GAME + k + ':' + n, vu = YEAR_VU.has(id) ? ' vu' : ''; // repère de yearPop sur l'image (logo ou carte)
      return (h.includes('class="seal-logo"') ? h.replace('class="seal-logo"', `class="seal-logo${vu}"`) : h.replace('<img ', `<img class="${vu.trim()}" `)).replace('<img ', `<img data-yp="${esc(id)}" `); };
    return !im.length ? '' : `<span class="year-pics${l.length ? '' : ' cartes'}" aria-hidden="true">${im.map(marque).join('')}</span>`; };
  const row = ([st, i]) => { const t = tops.get(i), ix = setIndex(i), cb = window.CallItCourbes ? window.CallItCourbes.set(st, ix) : ''; // courbe du set complet (courbes-sets.js)
    return `<a class="seal-coll" href="#/recherche?set=${i}"><span class="thumb set-chase">${cimg(t.ci)}</span><span class="mid">${logo(st)}<b>${esc(setName(st))}</b><span>${F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n)}${t.p ? ' · ' + F('jusqu’à {0}', eur(t.p)) : ''}</span>${cb ? `<span>${F('Set complet ≈ {0}', eur(ix.full.v))}</span>` : ix && ix.full.n >= 3 ? `<span>${F('Set complet ≈ {0}', eur(ix.full.v))} · ${pct(ix.full.ch)}</span><span>${F('Top 3 cartes')} · ${pct(ix.top.ch)} ${F('sur 30 j')}</span>` : ''}</span>${cb}</a>`; };
  const q = v => { const u = new URLSearchParams(params); v ? u.set('zone', v) : u.delete('zone'); return '#/recherche?' + u; };
  return `<div class="sect between" style="padding-top:22px"><h2 class="h2">${F('Par collection')}</h2></div>

  ${nJa ? `<div class="pad chips" style="padding-top:8px"><a class="chip ${!ja ? 'on' : ''}" href="${q('')}">${F('International')}</a><a class="chip ${ja ? 'on' : ''}" href="${q('japon')}">${F('Asie')}</a></div>` : ''}
  <div class="pad row" style="gap:8px;justify-content:flex-end;padding-top:4px"><button class="linkbtn small" data-act="setopenall" data-z="${zk}" data-v="1">${F('Tout déplier')}</button><button class="linkbtn small" data-act="setopenall" data-z="${zk}" data-v="0">${F('Tout replier')}</button></div>
  ${years.map(y => { const k = zk + 'y:' + y, o = SET_OPEN.has(k), xs = Y.get(y);
    return `<button class="seal-year" data-act="setopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}<b>${esc(y)}</b><span class="sub">${F(xs.length > 1 ? '{0} collections' : '{0} collection', xs.length)}</span>${o ? '' : pics(k, xs)}</button>${o ? `<div class="seal-colls">${xs.map(row).join('')}</div>` : ''}`; }).join('')}`;
}

/* ---------- Scanner une carte : photo → lecture du texte (OCR, dans le téléphone) → cartes candidates ---------- */
let scanState = null; // { status: 'lecture'|'fini'|'erreur', progress, text, results, nums, sure, langs }
const scanInput = () => `<input type="file" accept="image/*" capture="environment" id="scanfile" hidden>`;
// Avec un mot (« Scanner ») là où l'icône seule ne dit pas à quoi elle sert
const scanBtn = (cls = 'iconbtn', label = '') => `<label class="${cls}" for="scanfile" role="button" aria-label="Scanner une carte avec l’appareil photo" title="Scanner une carte">${icon('camera', label ? 18 : 20)}${label ? ' <span>' + esc(label) + '</span>' : ''}</label>${scanInput()}`;
let ocrWorker = null;
function loadScript(src) { return new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
// Barre de progression du scan photo. La 2e lecture se fait en plusieurs morceaux (part = [morceau, nombre]) : la barre avance d'un seul trait.
function scanBar(p) {
  if (!scanState || scanState.status !== 'lecture') return;
  if (scanState.part) p = (scanState.part[0] + p) / scanState.part[1];
  scanState.progress = p; const b = document.querySelector('.scan-bar > span'); if (b) b.style.transform = `scaleX(${Math.min(1, p)})`;
}
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
  const base = new URL('vendor/ocr/', location.href).href;
  ocrWorker = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true,
    logger: m => { if (m.status === 'recognizing text') scanBar(m.progress); } });
  return ocrWorker;
}
/* Cartes japonaises. Le premier lecteur ne connaît que l'alphabet latin : sur une carte japonaise il lit le numéro (025/165),
   parfois le code du set (SV2a), jamais le nom. Un 2e lecteur, japonais (données jpn 4.0.0_best_int, 2 Mo), lit le nom ; il n'est
   chargé que si la 1re lecture ne suffit pas, puis il reste sur l'appareil. Il lit aussi les noms des cartes chinoises en kanji. */
let ocrJaP = null;
const getOcrJa = () => ocrJaP || (ocrJaP = (async () => {
  if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
  const base = new URL('vendor/ocr/', location.href).href;
  return Tesseract.createWorker('jpn', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true,
    logger: m => { if (m.status === 'recognizing text') scanBar(m.progress); } });
})().catch(e => { ocrJaP = null; throw e; }));
// Nom japonais réduit à ce que la lecture distingue bien : sans espaces ni lettres latines (ex, V, VMAX), hiragana écrits en katakana,
// sans ゛ ni ゜ (バ, パ et ハ comptent pareil), petits signes en grand (ィ = イ), et les signes que la lecture confond (ー/一, ロ/口, カ/力…).
const JA_MAP = { 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ', 'ヵ': 'カ', 'ヶ': 'ケ',
  '一': 'ー', '-': 'ー', '‐': 'ー', '−': 'ー', '─': 'ー', '━': 'ー', '~': 'ー', '〜': 'ー', '口': 'ロ', '力': 'カ', '工': 'エ', '夕': 'タ', '二': 'ニ', '八': 'ハ', '卜': 'ト', '千': 'チ', '才': 'オ', '三': 'ミ', '匕': 'ヒ' };
function jaSkel(s) {
  let o = '';
  for (let ch of String(s || '').normalize('NFKC').normalize('NFD')) {
    const u = ch.charCodeAt(0);
    if (u === 0x3099 || u === 0x309a) continue;
    if (u >= 0x3041 && u <= 0x3096) ch = String.fromCharCode(u + 0x60);
    ch = JA_MAP[ch] || ch;
    if (/[\u30a1-\u30fa\u30fc\u3400-\u9fff\uf900-\ufaff]/.test(ch)) o += ch;
  }
  return o;
}
// Noms d'une carte en japonais ou en chinois, réduits ; aussi sans la précision entre parenthèses (« 博士の研究（オーリム博士） »)
const JA_NAMES = new Map();
function jaNames(c) {
  let v = JA_NAMES.get(c); if (v) return v; v = [];
  for (const l of ['ja', 'zh-tw', 'zh-cn']) {
    const n = c.n && c.n[l]; if (!n) continue;
    for (const k of new Set([jaSkel(n), jaSkel(n.split(/[（(]/)[0])])) if (k.length >= 3) v.push([l, k]);
  }
  JA_NAMES.set(c, v); return v;
}
// Plus petit nombre de signes à changer pour retrouver p quelque part dans t (0 : p est lu tel quel)
function subDist(p, t) {
  const m = p.length; let prev = new Array(m + 1), cur = new Array(m + 1), best = m;
  for (let i = 0; i <= m; i++) prev[i] = i;
  for (let j = 1; j <= t.length; j++) {
    cur[0] = 0; const tj = t[j - 1];
    for (let i = 1; i <= m; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (p[i - 1] === tj ? 0 : 1));
    if (cur[m] < best) { best = cur[m]; if (!best) return 0; }
    const x = prev; prev = cur; cur = x;
  }
  return best;
}
// Nom de la carte lu dans T (texte japonais réduit) : { l: langue, k: nom réduit, d: signes mal lus }. Quand le numéro de la carte
// a été lu (withNum), un signe mal lu est toléré à partir de 4 signes, deux à partir de 7 ; sans numéro, à partir de 5 et de 8.
// Un nom de 3 signes doit toujours être lu exactement.
function jaHit(c, T, TS, withNum) {
  let best = null;
  for (const [l, k] of jaNames(c)) {
    const max = withNum ? (k.length >= 7 ? 2 : k.length >= 4 ? 1 : 0) : (k.length >= 8 ? 2 : k.length >= 5 ? 1 : 0);
    let d = T.includes(k) ? 0 : 99;
    if (d && max) { let miss = 0; for (const ch of k) if (!TS.has(ch)) miss++; if (miss <= max) d = subDist(k, T); }
    if (d <= max && (!best || d < best.d || (d === best.d && k.length > best.k.length))) best = { l, k, d };
  }
  return best;
}
function prepImage(file) {
  return new Promise((ok, ko) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
      g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(img.src); ok(cv);
    }; img.onerror = ko; img.src = URL.createObjectURL(file);
  });
}
// Associe le texte lu aux cartes : numéro « 65/82 » d'abord, puis le nom (toutes langues).
// ja : ce que le lecteur japonais a lu (2e lecture), pour les noms en japonais ou en chinois.
/* Noms des attaques et des talents des cartes Pokémon, dans toutes les langues (data/attaques-pkm.json, fait par
   outils/attaques_pkm.py) : chargés à l'ouverture d'un écran de scan Pokémon. Sur une photo floue, le nom d'une attaque lu
   désigne souvent la carte même quand son nom est mal lu (Sabrina's Gengar tenue en main, 4/12/2026). */
let ATTAQUES = null, attaquesP = null;
function chargerAttaques() {
  if (GAME !== 'pkm') return Promise.resolve(null);
  if (!attaquesP) attaquesP = fetch('data/attaques-pkm.json').then(r => r.ok ? r.json() : null).then(d => {
    // « @fr,it » en tête : les langues où ce nom est imprimé (voir langueAttaques)
    if (d) ATTAQUES = Object.entries(d).map(([n, k]) => { const ks = k.split(' '), lg = ks[0] && ks[0][0] === '@' ? ks.shift().slice(1).split(',') : []; return [' ' + n.replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ', [...new Set(ks)].map(x => BYKEY.get(x)).filter(Boolean), lg]; }).filter(x => x[1].length && x[0].length >= 7); // 5 lettres au moins (noms japonais écartés)
    return ATTAQUES;
  }).catch(() => { attaquesP = null; return null; });
  return attaquesP;
}
// Un nom d'attaque ou de talent de cette carte lu sur la photo (« Psychic », « Steam Blast » : noms imprimés en lettres latines)
function attaqueLue(c, text) {
  if (!ATTAQUES || !c) return false;
  const tw = ' ' + norm(text || '').replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ';
  return ATTAQUES.some(([n, cs]) => cs.includes(c) && tw.includes(n));
}
/* Langue de la carte d'après ses attaques et talents lus sur la photo (07/12/2026, Jérémie : « tu dois lire les attaques pour
   identifier la langue »). cs : la carte et ses éditions au même dessin. Rend les langues des noms lus qui sont ceux de ces cartes
   (ex. ['it'] pour « Annulla ») ; plusieurs langues quand le nom s'écrit pareil (« Psychic » en anglais et en allemand). */
function langueAttaques(cs, text) {
  if (!ATTAQUES || !cs || !cs.length || !text) return [];
  const tw = ' ' + norm(text).replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ', vus = [];
  // Nom lu à une lettre près (18/12/2026 : « Pistoia ad Acqua » pour « Pistola ad Acqua » sur une carte brillante) : seulement
  // pour les noms d'au moins 9 signes de CETTE carte, donc sans risque de tomber sur le nom d'une autre.
  const presque = n => { if (n.length < 11) return false; for (let i = 0; i + n.length <= tw.length; i++) { let e = 0; for (let j = 0; j < n.length && e < 2; j++) if (tw[i + j] !== n[j]) e++; if (e < 2) return true; } return false; };
  for (const [n, xs, lg] of ATTAQUES) if (lg.length && cs.some(c => xs.includes(c)) && (tw.includes(n) || presque(n))) vus.push(lg);
  if (!vus.length) return [];
  // la langue que le plus de noms lus désignent (un nom commun à deux langues compte pour les deux)
  const n = {}; for (const lg of vus) for (const l of lg) n[l] = (n[l] || 0) + 1;
  const max = Math.max(...Object.values(n));
  return Object.keys(n).filter(l => n[l] === max);
}
// Mots imprimés sur toutes les cartes d'une langue (faiblesse, retraite…), lus sans accents
const LANG_MOTS = { en: /\b(weakness|retreat)\b/, fr: /\b(faiblesse|retraite|pouvoir pokemon)\b/, de: /(schwache|ruckzug|riickzug)/, it: /\b(debolezza|ritirata|potere pokemon)\b/, es: /\b(debilidad|retirada)\b/, pt: /\b(fraqueza|recuo)\b/ };
/* Langue de cet exemplaire d'après le texte lu : ses attaques et talents d'abord (« Destructive Roar » → anglais, « Annulla » →
   italien), puis les mots de toutes les cartes. '' si le texte ne permet pas de trancher (07/12/2026, Jérémie). */
// Mots courants du texte des attaques, propres à chaque langue (lus sans accents) : ils départagent quand un nom d'attaque
// s'écrit pareil dans deux langues (« Attacco Rapido » en italien et en portugais) ou qu'aucun nom n'est lu (18/12/2026).
const LANG_COURANTS = { en: /\b(damage|this attack|flip a coin|your opponent|heads|tails|pokemon power|asleep|bench)\b/g, fr: /\b(degats|cette attaque|lancez|votre adversaire|face|pile|pouvoir pokemon|endormi|banc)\b/g, de: /\b(schaden|diese attacke|wirf eine|dein gegner|kopf|zahl|schlaft|bank)\b/g,
  it: /\b(danni|questo attacco|infligge|lancia una|il tuo|lunghezza|croce|potere pokemon|essere usato|avversario|addormentato|panchina)\b/g, es: /\b(puntos de dano|este ataque|lanza una|tu rival|longitud|cruz|poder pokemon|dormido|banca)\b/g, pt: /\b(pontos de dano|este ataque causa|jogue uma|seu oponente|comprimento|coroa|poder pokemon|adormecido|banco)\b/g };
function langueCourante(t, langs) {
  const n = langs.map(l => [l, LANG_COURANTS[l] ? new Set(t.match(LANG_COURANTS[l]) || []).size : 0]).sort((a, b) => b[1] - a[1]);
  return n[0] && n[0][1] >= 2 && (!n[1] || n[0][1] >= n[1][1] + 2) ? n[0][0] : '';
}
/* Langue du texte lui-même, sans regarder la base (22/12/2026, Jérémie : « tu peux juste reconnaître la langue du texte non ? ») :
   mots propres à une langue, reconnus même collés (« questolattacco ») ; deux au moins, et deux de plus que toute autre langue. */
const MOTS_TEXTE = {
  en: /(opponent|damage|attached|shuffle|benched|weakness|retreat|discard|this attack|flip a coin|pokemon power|evolves from)/g,
  fr: /(adversaire|attaque|degats|attachee|melange|cette carte|faiblesse|retraite|defausse|lancez|pouvoir pokemon|endormi)/g,
  de: /(gegner|schaden|angelegt|attacke|dieses|mische|fahigkeit|deines|schwache|ruckzug|munze)/g,
  it: /(assegnat|questo|avversari|panchina|infligge|attacco|rimischia|mazzo|moneta|difensore|debolezza|ritirata|lunghezza|potere pokemon|addormentat)/g,
  es: /(puntos de|tu rival|lanza una|moneda|este ataque|descarta|debilidad|longitud|tu turno|tus pokemon)/g,
  pt: /(pontos de|oponente|esse ataque|este ataque causa|jogue uma|habilidade|fraqueza|recuo|comprimento|voce|seus pokemon)/g };
function langueTexte(text) {
  const t = norm(text || ''), n = Object.keys(MOTS_TEXTE).map(l => [l, new Set(t.match(MOTS_TEXTE[l]) || []).size]).sort((a, b) => b[1] - a[1]);
  return n[0][1] >= 2 && n[0][1] >= n[1][1] + 2 ? n[0][0] : '';
}
// Part des lettres de n retrouvées dans le meilleur passage de t (distance d'édition, début et fin libres dans t)
function ressemble(n, t) {
  let av = new Array(t.length + 1).fill(0);
  for (let i = 1; i <= n.length; i++) { const l = [i]; for (let j = 1; j <= t.length; j++) l[j] = Math.min(av[j] + 1, l[j - 1] + 1, av[j - 1] + (n[i - 1] === t[j - 1] ? 0 : 1)); av = l; }
  return 1 - Math.min(...av) / n.length;
}
// Une attaque de cette carte occidentale, en entier ou presque, dans le texte lu (« wsquarciolsonico » pour « Squarcio Sonico »)
function attaqueOuest(c, text) {
  const net = x => norm(x || '').replace(/[^a-z0-9]+/g, ' ').trim(), t = net(text);
  return !!ATTAQUES && !!t && ATTAQUES.some(([n, cs, lg]) => lg.length && cs.includes(c) && net(n).length >= 10 && ressemble(net(n), t) >= 0.85);
}
function langueLue(c, text) {
  if (!c || !text) return '';
  // La base n'a pas toutes les langues (Team Rocket sans l'italien) : une langue occidentale lue sur la carte passe devant
  const ecrite = PKM && c.set.reg === 'en' ? langueTexte(text) : '';
  if (ecrite && !c.langs.includes(ecrite)) return ecrite;
  const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
  if (langs.length === 1) return langs[0];
  const t = norm(text), mots = langs.filter(l => LANG_MOTS[l] && LANG_MOTS[l].test(t));
  const atk = langueAttaques([c], text).filter(l => langs.includes(l));
  if (atk.length === 1) return atk[0];
  if (atk.length > 1) { const deux = atk.filter(l => mots.includes(l)); return deux.length === 1 ? deux[0] : langueCourante(t, atk); }
  return (mots.length === 1 ? mots[0] : mots.length ? langueCourante(t, mots) : langueCourante(t, langs)) || ecrite;
}
function matchScan(text, ja) {
  const t = norm(text).replace(/[|]/g, '/');
  const nums = [...t.matchAll(/\b([a-z]{0,3}\d{1,3}[a-z]?|\d{4})\s*\/\s*([a-z]{0,3}\d{1,3})\b/g)].map(m => [m[1].replace(/^0+(?=\d)/, ''), m[2].replace(/^0+(?=\d)/, '')]);
  const words = new Set(t.split(/[^a-z0-9éèêàâîïôûùç'-]+/).filter(w => w.length >= 3));
  const nameScore = c => { let best = 0; for (const n of Object.values(c.n)) { const nn = norm(n); if (nn.length >= 3 && t.includes(nn)) best = Math.max(best, 3 + nn.length / 10); else { const parts = nn.split(/[\s-]+/).filter(w => w.length >= 3); const hit = parts.filter(w => words.has(w)).length; if (hit) best = Math.max(best, hit / parts.length * 2); } } return best; };
  // Nom japonais ou chinois (voir jaHit pour les signes mal lus tolérés)
  const T = ja ? jaSkel(ja) : '', TS = new Set(T), jh = new Map();
  const jaOf = c => { if (!T) return null; if (!jh.has(c)) jh.set(c, jaHit(c, T, TS, nums.length > 0)); return jh.get(c); };
  // Code du set, imprimé en lettres latines sur les cartes japonaises (SV2a, S12a, SM12a, M1L…)
  const up = ' ' + String(text || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
  const codeIn = c => c.set.reg === 'ja' && c.set.id.length >= 3 && /\d/.test(c.set.id) && up.includes(' ' + c.set.id.toUpperCase() + ' ');
  // Noms d'attaques et de talents lus (« Call of the Night », « Danseflamme ») : rare = +3 par nom, courant (> 60 cartes) = +1
  const atk = new Map(), atkN = new Map(); // atkN : combien de noms d'attaque rares différents de cette carte sont lus
  if (ATTAQUES && GAME === 'pkm') {
    const tw0 = ' ' + t.replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ';
    /* Nom d'un seul mot coupé par un reflet (« Meteorpug », « Puliscopp », « teorpugno ») : un morceau de 7 lettres au moins,
       qui fait au moins les trois quarts du nom, compte aussi (Metagross italienne en pochette, 13/12/2026) */
    const bouts = tw0.split(' ').filter(w => w.length >= 7 && /^[a-z]+$/.test(w));
    const coupe = n => { const m = n.trim(); if (m.includes(' ') || m.length > 16) return false; return bouts.some(b => b.length >= m.length * 0.75 && b.length < m.length && (m.startsWith(b) || m.endsWith(b))); };
    /* Nom de plusieurs mots lu avec des lettres fausses sur une carte brillante (20/12/2026, Feunard V de Jérémie :
       « Rolymoyphe Multicaudal » pour « Polymorphe Multicaudal ») : les mots se suivent, chaque mot de 8 lettres ou plus
       à 2 lettres près (même longueur), les plus courts exacts, et au moins un mot exact de 8 lettres ou plus. */
    const mots = tw0.trim().split(' ');
    const proche = (a, b) => { if (a === b) return 0; if (a.length !== b.length || a.length < 8) return 9; let e = 0; for (let i = 0; i < a.length && e < 3; i++) if (a[i] !== b[i]) e++; return e; };
    const abime = n => { const w = n.trim().split(' '); if (w.length < 2 || n.length < 14) return false;
      for (let i = 0; i + w.length <= mots.length; i++) { let ok = true, exact = false; for (let j = 0; j < w.length && ok; j++) { const e = proche(mots[i + j], w[j]); if (e > 2) ok = false; else if (!e && w[j].length >= 8) exact = true; } if (ok && exact) return true; } return false; };
    for (const [n, cs] of ATTAQUES) if (tw0.includes(n) || (bouts.length && coupe(n)) || abime(n)) { const w = cs.length <= 60 ? 3 : 1; for (const c of cs) { atk.set(c, Math.min(6, (atk.get(c) || 0) + w)); if (w === 3) atkN.set(c, (atkN.get(c) || 0) + 1); } }
  }
  /* Numéro du Pokédex imprimé sous l'illustration des cartes récentes (« N. 0376 », « No. 0376 », « N° 0376 », « Nr. 0376 »),
     souvent mieux lu que le nom ou le petit numéro du bas (Metagross italienne dans une pochette, 13/12/2026) : +2 aux cartes de
     ce Pokémon. Seul, il ne propose rien (une quarantaine de Metagross) ; avec une attaque ou le nom, il les départage. */
  const dexLus = new Set();
  for (const mm of t.matchAll(/(\bn[or]?\s*[.°º:]?\s*)?\b(0\d{3}|10[0-2]\d)\b(?=([^\n]{0,40}pokemon)?)/g)) if (mm[1] || mm[3]) { const d = +mm[2]; if (d >= 1) dexLus.add(d); }
  const fort = []; // cartes désignées par deux indices lus parmi : le nom, une attaque rare, le n° du Pokédex
  const scored = [];
  for (const c of CARDS) {
    let sc = 0;
    for (const [a, b] of nums) { if (c.numN === a) { sc += 3; if (totN(c) === b.replace(/\D/g, '') || norm(totN(c)) === b) sc += 3; } }
    const j = jaOf(c);
    if (sc || !nums.length || j) {
      const nmS = nameScore(c), atS = atk.get(c) || 0, dexOk = !!(c.dex && dexLus.has(c.dex));
      let ns = nmS + atS + (dexOk ? 2 : 0);
      if (!nums.length && ((nmS >= 3) + Math.min(2, atkN.get(c) || 0) + dexOk) >= 2) fort.push(c);
      if (j) ns = Math.max(ns, j.d ? 3.2 - j.d / 10 : 3.5 + j.k.length / 10);
      // Nom japonais lu mais numéro mal lu (« 8/165 » pour « 025/165 ») : la carte reste proposée, devant si le total du set va
      if (!sc && j && nums.some(([, b]) => totN(c) === b.replace(/\D/g, ''))) ns += 3;
      sc += ns; if (!nums.length && ns < 2) sc = 0;
      if (sc && nums.length && codeIn(c)) sc += 4;
    }
    if (sc >= 3) scored.push([c, sc]);
  }
  scored.sort((a, b) => b[1] - a[1] || (b[0].set.reg === 'en') - (a[0].set.reg === 'en'));
  const top = scored.length ? scored[0][1] : 0;
  // Carte sûre : une seule carte de la base a à la fois son numéro ET son nom entier lus sur la photo. Le nom se lit mot à mot
  // (« Mew » ne se reconnaît pas dans « Mewtwo ») et dans une langue où la carte est imprimée (pas sa traduction).
  // Si plusieurs cartes restent, on les départage dans cet ordre : le total du set lu sur la photo (« /82 »), puis les langues
  // que je suis (la carte indonésienne porte le même nom que l'anglaise), puis le nom le plus long (« Hitmonchan ex » se lit
  // aussi dans « Rocket's Hitmonchan ex »). Les autres candidates ne sont alors plus proposées. langs : les langues du nom lu.
  const plain = x => x.replace(/[^a-z0-9'-]+/g, ' ').trim(), tw = ' ' + plain(t) + ' ', ex = excluded();
  const names = c => { const r = (c.langs.length ? c.langs : Object.keys(c.n)).map(l => [l, c.n[l] ? plain(norm(c.n[l])) : '']).filter(x => x[1].length >= 3 && tw.includes(' ' + x[1] + ' ')); const j = jaOf(c); if (j) r.push([j.l, j.k]); return r; };
  const total = c => nums.some(([a, b]) => c.numN === a && (totN(c) === b.replace(/\D/g, '') || norm(totN(c)) === b));
  let both = scored.filter(([c]) => nums.some(([a]) => c.numN === a)).map(([c]) => [c, names(c)]).filter(x => x[1].length);
  if (both.length > 1) both = both.filter(([c]) => total(c));
  if (both.length > 1) both = both.map(([c, ns]) => [c, ns.filter(x => !ex.has(x[0]))]).filter(x => x[1].length);
  if (both.length > 1) { const len = x => Math.max(...x[1].map(y => y[1].length)), mx = Math.max(...both.map(len)); both = both.filter(x => len(x) === mx); }
  // Le total lu (« /146 ») ne va pas avec la carte trouvée alors qu'une autre carte a ce numéro ET ce total : pas sûre
  // (« Venusaur » 1/16 de Pokémon Rumble lu sur un « Venusaur EX » 1/146 dont le « EX » n'a pas été lu)
  if (both.length === 1 && !total(both[0][0]) && scored.some(([o]) => o !== both[0][0] && total(o))) both = [];
  if (both.length === 1) return { nums, results: [both[0][0]], sure: true, langs: both[0][1].map(x => x[0]) };
  // Carte japonaise : le code du set et le numéro complet (« SV2a » et « 025/165 ») suffisent, même sans le nom
  const coded = scored.filter(([c]) => codeIn(c) && total(c));
  if (coded.length === 1) { const c = coded[0][0]; return { nums, results: [c], sure: true, langs: c.langs.slice(0, 1) }; }
  return { nums, results: scored.filter(x => x[1] >= Math.max(3, top * 0.6)).slice(0, 30).map(x => x[0]), sure: false, langs: [], atk, egal: scored.length > 1 && scored[1][1] === top, fort: fort.filter(c => !c.x).slice(0, 12) };
}
/* 2e lecture, quand la 1re ne suffit pas : on cherche la carte sur la photo et on la remet droite (redresse.js), puis on relit
   de plus près le bas (numéro, code du set) et le haut (le nom), en japonais sauf sur une carte occidentale (mots « Weakness »,
   « Faiblesse »… lus en 1re lecture). Carte pas trouvée sur la photo : toute la photo en japonais. On s'arrête dès que la carte est sûre.
   Réglages choisis sur 10 cartes japonaises en photo (27/11/2026) : le haut lu de deux façons (texte épars en 1 200 px, bloc en 900 px)
   donne le nom des 10, le bas en 2 000 px donne le numéro de 7. Une 3e lecture du haut (texte épars en 900 px) n'a trouvé aucune carte
   de plus sur 20 photos et coûtait 1 à 4 s : écartée. */
const WEST_WORDS = /\b(weakness|resistance|retreat|faiblesse|retraite|schwache|resistenz|ruckzug|debilidad|resistencia|retirada|debolezza|resistenza|ritirata|fraqueza|recuo)\b/;
async function scanCloser(file, st, base) {
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const west = WEST_WORDS.test(norm(base));
  const jaP = west ? null : getOcrJa(); if (jaP) jaP.catch(() => {}); // le lecteur japonais se charge pendant les autres lectures
  const url = URL.createObjectURL(file); let card = null;
  try { const img = await ld(url), R = window.CallItRedresse, det = R && R.detectCorners(img); if (det && det.ok) card = await ld(R.warp(img, det.q, 0, 1600)); }
  catch (e) { card = null; } finally { URL.revokeObjectURL(url); }
  // Bande de la carte redressée, de y0 à y1 (en part de sa hauteur), agrandie à la largeur voulue
  const cut = (y0, y1, width, filter) => { const W = card.naturalWidth, H = card.naturalHeight, k = width / W, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.max(8, Math.round((y1 - y0) * H * k)); const g = c.getContext('2d'); g.filter = filter; g.drawImage(card, 0, y0 * H, W, (y1 - y0) * H, 0, 0, c.width, c.height); return c; };
  const F14 = 'grayscale(1) contrast(1.4)', steps = [];
  if (card) steps.push(['eng', '11', () => cut(0.84, 1, 2000, 'grayscale(1) contrast(1.8)')]);
  if (west) { if (card) steps.push(['eng', '6', () => cut(0, 0.17, 1200, F14)]); }
  else if (card) steps.push(['jpn', '11', () => cut(0, 0.17, 1200, F14)], ['jpn', '6', () => cut(0, 0.17, 900, F14)]);
  else steps.push(['jpn', '3', () => prepImage(file)]);
  // « 200, 165 » : la barre du numéro est souvent lue comme une virgule
  const fix = x => x.replace(/\b(\d{3})\s*[,.]\s*(\d{3})\b/g, '$1/$2');
  let text = '', ja = '', m = null;
  for (let i = 0; i < steps.length; i++) {
    const [lang, psm, src] = steps[i]; st.part = [i, steps.length];
    try {
      const w = lang === 'eng' ? await getOcr() : await jaP;
      await w.setParameters({ tessedit_pageseg_mode: psm });
      const r = (await w.recognize(await src())).data.text || '';
      if (lang === 'eng') text += '\n' + r; else ja += '\n' + r;
    } catch (e) { if (lang === 'jpn') break; continue; } // lecteur japonais indisponible (hors ligne) : on garde le reste
    m = matchScan(base + '\n' + fix(text), ja);
    if (m.sure) break;
  }
  try { if (card) await (await getOcr()).setParameters({ tessedit_pageseg_mode: '6' }); } catch (e) {}
  st.part = null;
  return { text: fix(text), ja, m };
}
/* Entonnoir, dernière étape (30/11/2026) : le dessin a trouvé la carte, mais la même illustration existe dans plusieurs éditions
   (Yu-Gi-Oh! réimprimé dans plusieurs sets, Magic, One Piece). Seule la petite zone du code imprimé les sépare : on ne lit
   qu'elle, agrandie, et on la compare aux quelques éditions possibles. Renvoie la carte si une seule édition y correspond. */
// Réimpressions au même dessin qui n'ont pas d'image dans la base (sets japonais récents : M2a, MC…) : même Pokémon (ou même nom
// pour un dresseur) et même illustrateur. Sans image, elles n'ont pas d'empreinte : le dessin seul ne peut pas les proposer (30/11/2026).
// Même carte dans une autre édition ou langue : même Pokémon (ou même nom) et même illustrateur
const sigCarte = c => c.i == null ? '' : (c.dex ? 'd' + c.dex : 'n' + norm((c.n && (c.n.en || c.nEn || c.n.ja || c.n.fr)) || '')) + '|' + c.i;
const memeCarte = (a, b) => !!sigCarte(a) && sigCarte(a) === sigCarte(b);
// La même carte en holo et en non holo dans le même set (Jungle, Fossile, Team Rocket, Neo Discovery, sets e-Card) : celle-ci d'abord
const JUMELLES_SETS = new Set(['base2', 'base3', 'base5', 'neo2', 'ecard1', 'ecard2', 'ecard3']);
function scanJumelles(c) {
  if (GAME !== 'pkm' || !c || !c.set || c.set.reg !== 'en' || !JUMELLES_SETS.has(c.set.id) || !sigCarte(c)) return [];
  const nom = norm(c.n && c.n.en || ''), xs = CARDS.filter(x => x !== c && x.set === c.set && !x.x && norm(x.n && x.n.en || '') === nom && memeCarte(x, c) && (x.f & 1) !== (c.f & 1));
  return xs.length ? [c, ...xs] : [];
}
function scanSoeurs(list) {
  if (GAME !== 'pkm' || !list || !list.length || typeof CARDS === 'undefined') return [];
  const sig = sigCarte;
  const want = new Set(list.map(sig).filter(Boolean)), have = new Set(list);
  return want.size ? CARDS.filter(c => !have.has(c) && !c.x && c.i != null && want.has(sig(c))).slice(0, 12) : [];
}
/* Les cartes impossibles ne sont plus proposées (23/12/2026, Jérémie, Dracaufeu italien 4/102 : « pq il me suggère des cartes
   qu'elles ne sont certainement pas ? »). « Même Pokémon, même illustrateur » (scanSoeurs) ramenait aussi d'autres dessins du même
   artiste (Tempête 103, EX Dragon 100).
   - photo reconnue (scanMemeDessin) : seulement cette carte dans ses éditions, sans celles dont l'image officielle montre un
     autre dessin (ctx.autres, voir scanAutresDessins) ;
   - ctx.vus : images officielles vraiment retrouvées dans la photo ; ctx.nonVus : cherchées, pas retrouvées, donc retirées ;
   - texte lu dans une langue occidentale : pas les japonaises, et l'inverse ;
   - réimpression anniversaire : pas sans son tampon, si l'original est proposé.
   ctx.garde : cartes jamais retirées (numéro lu, éditions à départager). S'il ne restait rien, la liste est rendue telle quelle. */
// Les cartes au dessin de la photo, d'après l'empreinte : dessin sûr, ou les 3 premières sont la même carte dans plusieurs éditions
function scanMemeDessin(im) {
  if (!im || !im.list || !im.list.length) return [];
  if (im.sure) return im.group || [];
  const c0 = im.list[0].c, xs = im.list.slice(0, 3);
  return im.how === 'carte' && im.best <= DESSIN_NET && xs.length === 3 && xs.every(x => memeCarte(x.c, c0)) ? im.list.filter(x => x.d <= im.best + 16 && memeCarte(x.c, c0)).map(x => x.c) : [];
}
function scanPlausibles(list, im, ctx) {
  if (GAME !== 'pkm' || !list || list.length < 2) return list;
  const garde = new Set(ctx.garde || []), vus = ctx.vus || [], nonVus = new Set(ctx.nonVus || []), autres = ctx.autres || new Set();
  const tri = (xs, f) => { const ys = xs.filter(c => garde.has(c) || f(c)); return ys.length ? ys : xs; };
  let out = list; const g = ctx.memes || scanMemeDessin(im); // ctx.memes : relevé au départ, im.group s'allonge ensuite
  if (g.length) out = tri(out, c => g.includes(c) || vus.includes(c) || (!autres.has(c) && g.some(x => memeCarte(c, x))));
  if (vus.length) out = tri(out, c => vus.includes(c) || (!nonVus.has(c) && vus.some(v => memeCarte(c, v))));
  if (ctx.reg) out = tri(out, c => !c.set || c.set.reg === ctx.reg);
  if (ctx.sansTampon && out.some(c => c.set && !TAMPON_SETS.has(c.set.id))) out = tri(out, c => !c.set || !TAMPON_SETS.has(c.set.id));
  return out;
}
/* Parmi cands, les cartes dont l'image officielle montre un AUTRE dessin que celles de base. Les deux images sont propres et droites :
   on fait glisser le centre de l'illustration de l'une sur l'autre (tailles 0,8 à 1,25) et on garde la meilleure ressemblance. Mesuré
   le 23/12/2026 : même dessin 0,55 à 1 (cadre, langue, holo différents), autre dessin 0,22 à 0,50. De proche en proche : une carte
   reliée à une édition déjà admise l'est aussi (Dracaufeu holo de 1999 et Célébrations se ressemblent via la japonaise).
   Carte sans image : on ne sait pas, elle n'est pas écartée. */
const DESSIN_PAREIL = 0.54, artVus = new Map();
function artGris(c) {
  if (!artVus.has(c)) artVus.set(c, new Promise(ok => {
    let l = ''; try { l = imgOrder(c, prefLang(c))[0]; } catch (e) { l = ''; } if (!l) return ok(null);
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = () => { artVus.delete(c); ok(null); };
    i.onload = () => { try {
      const v = document.createElement('canvas'), n = 63 * 88, L = new Float32Array(n); v.width = 63; v.height = 88;
      const g = v.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 63, 88);
      const p = g.getImageData(0, 0, 63, 88).data; for (let k = 0; k < n; k++) L[k] = 0.3 * p[k * 4] + 0.59 * p[k * 4 + 1] + 0.11 * p[k * 4 + 2]; ok(L);
    } catch (e) { ok(null); } };
    i.src = imgUrl(c, l, 'low');
  }));
  return artVus.get(c);
}
function artRessemble(A, B) {
  const val = (s, dx, dy) => { let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 15; y < 37; y++) for (let x = 14; x < 50; x++) { const X = Math.round(32 + (x - 32) * s + dx), Y = Math.round(26 + (y - 26) * s + dy); if (X < 0 || Y < 0 || X > 62 || Y > 87) continue; const a = A[y * 63 + x], b = B[Y * 63 + X]; n++; sa += a; sb += b; aa += a * a; bb += b * b; ab += a * b; }
    return (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-6); };
  let m = [-1, 1, 0, 0];
  for (let s = 0.8; s <= 1.26; s += 0.09) for (let dy = -8; dy <= 8; dy += 2) for (let dx = -4; dx <= 4; dx += 2) { const v = val(s, dx, dy); if (v > m[0]) m = [v, s, dx, dy]; }
  const [, s0, x0, y0] = m;
  for (const s of [s0 - 0.045, s0, s0 + 0.045]) for (let dy = y0 - 1; dy <= y0 + 1; dy++) for (let dx = x0 - 1; dx <= x0 + 1; dx++) { const v = val(s, dx, dy); if (v > m[0]) m = [v, s, dx, dy]; }
  return m[0];
}
async function scanAutresDessins(base, cands) {
  const xs = [...new Set([...base, ...cands])].slice(0, 24), art = new Map(); await Promise.all(xs.map(async c => { art.set(c, await artGris(c)); }));
  const admis = base.filter(c => art.get(c)), reste = new Set(xs.filter(c => !base.includes(c) && art.get(c)));
  if (!admis.length) return new Set();
  for (let i = 0; i < admis.length; i++) for (const c of [...reste]) { if (artRessemble(art.get(admis[i]), art.get(c)) >= DESSIN_PAREIL) { reste.delete(c); admis.push(c); } }
  return reste;
}
// Toutes les éditions de la 1re carte proposée (même Pokémon, même illustrateur), si une autre est aussi parmi les 6 premières
function scanEditions(list) {
  if (GAME !== 'pkm' || !list || list.length < 2 || typeof CARDS === 'undefined') return [];
  const c0 = list[0]; if (!c0 || !sigCarte(c0) || !list.slice(1, 6).some(c => memeCarte(c, c0))) return [];
  return [...new Set([c0, ...CARDS.filter(c => !c.x && memeCarte(c, c0))])].slice(0, 12);
}
const scanEstPromo = c => /(^|-)P$|promo/i.test(String(c && c.set && c.set.id || '')) || /プロモ|promo/i.test(Object.values((c && c.set && c.set.name) || {}).join(' '));
// Les versions 1re édition de la 1re carte proposée (même nom anglais, ou même Pokémon et même illustrateur) ; jamais une autre carte
function scanEd1Cartes(list) {
  const r0 = list && list[0]; if (!r0) return [];
  const nom = c => norm((c.n && c.n.en) || c.nEn || ''), n0 = nom(r0);
  return list.filter(c => c && (c.f & 2) && (c === r0 || memeCarte(c, r0) || (n0 && nom(c) === n0)));
}
// Promo en tête et même carte dans un set parmi les propositions : la carte du set passe devant (la promo juste après)
function scanPromoApres(list) {
  const c0 = list && list[0]; if (!c0 || !scanEstPromo(c0)) return list;
  const x = list.find(c => c !== c0 && !scanEstPromo(c) && memeCarte(c, c0));
  return x ? [x, ...list.filter(c => c !== x)] : list;
}
// Réimpressions à tampon anniversaire d'une carte : même nom anglais et même illustrateur dans une Collection Classique plus récente
const TAMPON_SETS = new Set(['cel25cc', '30th-c']);
let tamponIdx = null;
function scanTampons(c) {
  if (GAME !== 'pkm' || !c || !c.set || TAMPON_SETS.has(c.set.id) || c.i == null || typeof CARDS === 'undefined') return [];
  const nk = x => norm((x.n && x.n.en) || x.nEn || '').replace(/[^a-z0-9]/g, '') + '|' + x.i;
  if (!tamponIdx) { tamponIdx = new Map(); for (const x of CARDS) if (x.set && TAMPON_SETS.has(x.set.id) && x.i != null) { const k = nk(x); if (!tamponIdx.has(k)) tamponIdx.set(k, []); tamponIdx.get(k).push(x); } }
  return (tamponIdx.get(nk(c)) || []).filter(x => !c.set.date || !x.set.date || x.set.date > c.set.date);
}
// La même carte dans l'autre Collection Classique (Dracaufeu : Célébrations 25 ans et 30ᵉ Anniversaire), même région
function tamponFreres(c) {
  if (GAME !== 'pkm' || !c || !c.set || !TAMPON_SETS.has(c.set.id) || c.i == null) return [];
  const nk = x => norm((x.n && x.n.en) || x.nEn || '').replace(/[^a-z0-9]/g, '') + '|' + x.i;
  if (!tamponIdx) scanTampons({ set: { id: '' }, i: 0, n: { en: '' } });
  return ((tamponIdx && tamponIdx.get(nk(c))) || []).filter(x => x !== c && x.set.id !== c.set.id && x.set.reg === c.set.reg);
}
// Langue de la carte d'après le texte lu : 'ja' (kana), 'en' (beaucoup de mots en lettres latines : textes d'attaque en anglais,
// français, allemand…), '' si on ne sait pas. Une carte japonaise a aussi un peu de latin (illustrateur, © Nintendo) : d'où le seuil.
const SCAN_KANA = 30, SCAN_MOTS_OUEST = /\b(weakness|resistance|retreat|faiblesse|retraite|schwache|resistenz|ruckzug|debilidad|resistencia|retirada|debolezza|resistenza|ritirata|fraqueza|recuo|damage|degats|schaden|danni|dano|energy|energie|energia|opponent|adversaire|gegner|avversario|rival|pokemon actif|active pokemon|benched|banc|evolves|evolue|stage|niveau|basic|attack|attaque)\b/g;
/* Texte de la carte pas lu (photo floue) : même dessin en anglais et en japonais, rien ne départage (relevé du 4/12/2026).
   1. Langues des cartes dans les réglages : japonais retiré → occidentale (sûre possible) ; seulement le japonais → japonaise.
   2. Sinon, la langue de la dernière carte choisie après un scan qui hésitait (mise devant, pas « sûre »). */
function scanRegionPref() {
  const ex = new Set(S.excluded || []), ouest = LANGS.map(l => l[0]).filter(c => !ASIA.has(c));
  if (ex.has('ja') && ouest.some(c => !ex.has(c))) return { reg: 'en', sur: true };
  if (!ex.has('ja') && ouest.every(c => ex.has(c))) return { reg: 'ja', sur: true };
  let r = ''; try { r = localStorage.getItem('scanRegion') || ''; } catch (e) {}
  return r === 'en' || r === 'ja' ? { reg: r, sur: false } : null;
}
function scanRegion(text, ja) {
  // Mots du texte des cartes occidentales (faiblesse, dégâts, énergie…) : le lecteur japonais, passé sur une carte anglaise,
  // « voit » aussi des kana, et le latin seul ne suffit pas (illustrateur, © Nintendo sur les cartes japonaises)
  const t = norm(text || ''), ouest = new Set(t.match(SCAN_MOTS_OUEST) || []).size;
  const kana = ((ja || '') + ' ' + (text || '')).match(/[\u3040-\u30ff]/g) || [];
  const mots = (String(text || '').match(/[A-Za-zÀ-ÿ]{4,}/g) || []).length;
  scanRegion.vu = ouest + '/' + mots + '/' + kana.length;
  if (ouest >= 2) return 'en';
  return !ouest && kana.length >= SCAN_KANA && mots <= 6 ? 'ja' : '';
}
// Numéro « 102/193 » lu sur la photo qui correspond à cette carte (numéro et nombre de cartes du set)
function scanNumLu(c, text) {
  const t = norm(text || '');
  return [...t.matchAll(/\b([a-z]{0,3}\d{1,3}[a-z]?|\d{4})\s*\/\s*([a-z]{0,3}\d{1,3})\b/g)].some(m => c.numN === m[1].replace(/^0+(?=\d)/, '') && totN(c) === m[2].replace(/^0+(?=\d)/, '').replace(/\D/g, ''));
}
const CODE_ZONES = { ygo: [0.68, 0.79], op: [0.88, 1], mtg: [0.87, 1], pkm: [0.86, 1] };
// O/0, I/L/1, S/5, B/8, Z/2 se confondent à la lecture : on les écrit pareil des deux côtés
const codeNorm = x => String(x || '').toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/[^A-Z0-9]/g, '');
function codeMotif(c) {
  // Pokémon : « 4/102 » (le numéro et le total du set) ; les promos sans total (SWSH241) par leur numéro
  /* Gem Pack chinois (« 1405/07☆ », 15/12/2026) : le symbole de rareté est collé au numéro et se lit comme un chiffre
     (« 1405/074% ») ; pour ces numéros à 4 chiffres, rien n'est exigé après « /07 ». */
  /* Gem Pack (16/12/2026, vraies photos) : chiffres en italique, la barre se lit souvent « 7 » ou « 1 » et un espace se glisse
     au milieu (« 120170748 », « 26 06/074 ») ; seules les versions d'un même Pokémon sont comparées. */
  if (PKM && c.tot && /^\d{4}$/.test(String(c.num || ''))) { const n = String(c.num), b = totN(c); const re = new RegExp('(^|[^0-9])' + n.slice(0, 2) + ' ?' + n.slice(2) + ' ?[/17|] ?0?' + b); re.slash = true; return re; }
  if (PKM) { const a = String(c.numN || ''), b = totN(c); if (/^\d+$/.test(a) && /^\d+$/.test(b)) { const re = new RegExp('(^|[^0-9])0*' + a + '/0*' + b + '([^0-9]|$)'); re.slash = true; return re; } }
  if (GAME === 'ygo') { const m = String(c.num).match(/^([A-Z0-9]+)-([A-Z]{0,2})(\d+)$/i); if (m) return new RegExp(codeNorm(m[1]) + '[A-Z0-9]{0,2}' + codeNorm(m[3])); }
  const k = codeNorm(c.num); return k.length >= 3 ? new RegExp(k) : null;
}
/* Carte « couchée » trouvée dans une photo en hauteur (pochette de classeur, 13/12/2026 : le haut de la pochette et le bas de
   l'illustration pris pour une carte couchée) : on garde ses bords gauche et droit et on la prolonge vers le bas au format
   d'une carte, un peu plus long (le haut de la pochette est au-dessus de la carte). Sinon le cadre tel quel. */
function debout(img, q) {
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, w = (x1 - x0) * W, h = (y1 - y0) * H;
  if (!(H > W && w > h)) return q;
  const hh = Math.min(1 - y0, w * 88 / 63 * 1.15 / H);
  return [[x0, y0], [x1, y0], [x1, y0 + hh], [x0, y0 + hh]];
}
/* Le numéro « 115/162 » d'une carte lu dans le texte T à une faute près ? Nombre de chiffres différents (ajout, oubli, chiffre
   changé) entre « 115/162 » et le passage de T qui lui ressemble le plus. 9 : pas de numéro à comparer. */
function presque(c, T) {
  const a = String(c.numN || ''), b = totN(c); if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return 9;
  const P = a + '/' + b, n = P.length; let prev = new Array(n + 1).fill(0).map((_, j) => j), best = n;
  for (let i = 1; i <= T.length; i++) {
    const cur = [0]; // début libre dans T
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (T[i - 1] === P[j - 1] ? 0 : 1));
    if (cur[n] < best) best = cur[n]; prev = cur;
  }
  return best;
}
/* Numéro des Gem Pack chinoises (« 0803/07 » : Pokémon, version, volume), foncé et cerné de blanc (23/12/2026, vraies photos de
   Jérémie : lu 2 fois sur 4 dans une zone entière). On cherche la tache claire qui entoure le numéro, tout ce qui est autour
   devient blanc, son bord sombre est rogné, et elle est lue seule. Le numéro complet ne désigne qu'une carte, tous volumes
   confondus : la reconnaissance du dessin n'est pas nécessaire. Gardé s'il est lu 2 fois pareil, ou 3 fois si le dessin ne
   ressemble pas à ce Pokémon (im). Sans tache claire de la bonne forme (autres cartes), rien n'est lu. */
let gemParNum = null, gemBase = null; // gemBase : la liste de cartes dont vient gemParNum (elle change avec le jeu ou une mise à jour)
function gemCarte(t) {
  if (gemBase !== CARDS) gemBase = CARDS, gemParNum = new Map(CARDS.filter(c => c.tot && /^\d{4}$/.test(String(c.num || '')) && /^0?[1-9]$/.test(totN(c))).map(c => [c.num + '0' + (+totN(c)), c]));
  const m = String(t).replace(/\s+/g, '').match(/^(\d{4})[/17]?(0\d)$/); return m ? gemParNum.get(m[1] + m[2]) || null : null;
}
async function scanGem(file, im, worker) {
  const R = window.CallItRedresse, E = window.CallItEmpreinte; if (!PKM || !R || !file) return null;
  // Dessin net d'une autre carte, aucune Gem ressemblante : rien à chercher (la place est laissée à la lecture de son numéro)
  if (im && im.sure && im.best < DESSIN_NET && !im.list.slice(0, 12).some(x => x.c.tot && /^\d{4}$/.test(String(x.c.num || '')))) return null;
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const url = URL.createObjectURL(file); let card;
  try {
    const img = await ld(url), iw = img.naturalWidth, ih = img.naturalHeight, d = R.detectCorners(img); let q = d && d.ok ? d.q : null;
    if (!q && R.findCard) { const f = R.findCard(img); if (f && f.score >= 0.7) q = f.q; }
    if (!q) return null;
    if (E && E.allonge) q = E.allonge(q, iw, ih);
    card = await ld(R.warp(img, q, 0, 1400));
  } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
  const W = card.naturalWidth, H = card.naturalHeight, cw = Math.round(0.36 * W), ch = Math.round(0.1 * H), n = cw * ch;
  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const g = toile(cw, ch).getContext('2d', { willReadFrequently: true }); g.drawImage(card, 0.1 * W, 0.885 * H, cw, ch, 0, 0, cw, ch);
  const px = g.getImageData(0, 0, cw, ch).data, L = new Uint8Array(n), I = new Float64Array((cw + 1) * (ch + 1));
  for (let y = 0; y < ch; y++) for (let x = 0, s = 0; x < cw; x++) { const i = y * cw + x; L[i] = Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); s += L[i]; I[(y + 1) * (cw + 1) + x + 1] = I[y * (cw + 1) + x + 1] + s; }
  // Taches plus claires que leur voisinage (k fois la moyenne), de la forme du numéro
  const r = Math.round(W * 0.022), taches = [];
  for (const k of [1.15, 1, 1.35]) {
    const B = new Uint8Array(n), S = new Int32Array(n); let id = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const a = Math.max(0, x - r), b = Math.min(cw, x + r + 1), d = Math.max(0, y - r) * (cw + 1), e = Math.min(ch, y + r + 1) * (cw + 1);
      B[y * cw + x] = L[y * cw + x] > (I[e + b] - I[d + b] - I[e + a] + I[d + a]) / ((b - a) * ((e - d) / (cw + 1))) * k + 2 ? 1 : 0;
    }
    for (let i = 0; i < n; i++) if (B[i] && !S[i]) {
      id++; S[i] = id; const pile = [i]; let x0 = cw, x1 = 0, y0 = ch, y1 = 0;
      while (pile.length) {
        const j = pile.pop(), x = j % cw, y = (j - x) / cw; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let v = Math.max(0, y - 1); v <= Math.min(ch - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(cw - 1, x + 1); u++) { const t = v * cw + u; if (B[t] && !S[t]) { S[t] = id; pile.push(t); } }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (bw > 0.085 * W && bw < 0.15 * W && bh > 0.014 * H && bh < 0.034 * H && bw / bh > 3) taches.push({ S, id, x0, y0, bw, bh });
    }
  }
  if (!taches.length) return null;
  // La tache seule sur fond blanc, bord rogné de « rogne » pixels, agrandie à 56 px de haut (penchee : chiffres redressés)
  const image = ({ S, id, x0, y0, bw, bh }, rogne, penchee) => {
    const w = bw + 2, h = bh + 2; let M = new Uint8Array(w * h); const pile = [0]; M[0] = 1;
    while (pile.length) {
      const j = pile.pop(), x = j % w, y = (j - x) / w;
      for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (u < 0 || v < 0 || u >= w || v >= h || M[v * w + u] || (u && v && u <= bw && v <= bh && S[(y0 + v - 1) * cw + x0 + u - 1] === id)) continue;
        M[v * w + u] = 1; pile.push(v * w + u);
      }
    }
    for (let e = 0; e < rogne; e++) { const N = M.slice(); for (let y = 1; y <= bh; y++) for (let x = 1; x <= bw; x++) { const i = y * w + x; if (M[i - 1] || M[i + 1] || M[i - w] || M[i + w]) N[i] = 1; } M = N; }
    const val = i => L[(y0 + (i / w | 0) - 1) * cw + x0 + i % w - 1], vs = []; for (let i = 0; i < M.length; i++) if (!M[i]) vs.push(val(i));
    if (!vs.length) return null; vs.sort((a, b) => a - b);
    const lo = vs[vs.length * 0.04 | 0], hi = Math.max(lo + 1, vs[vs.length * 0.7 | 0]), c = toile(w, h), cg = c.getContext('2d'), D = cg.createImageData(w, h);
    for (let i = 0; i < M.length; i++) { const v = M[i] ? 255 : Math.max(0, Math.min(255, (val(i) - lo) * 255 / (hi - lo))); D.data.set([v, v, v, 255], i * 4); }
    cg.putImageData(D, 0, 0);
    const z = 56 / h, o = toile(Math.round(w * z) + 60, 96), og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, 96); og.imageSmoothingQuality = 'high';
    og.setTransform(z, 0, penchee ? 0.2 * z : 0, z, penchee ? 20 - 5.6 : 20, 20); og.drawImage(c, 0, 0); return o;
  };
  const w = worker ? await worker() : await getOcr(), voix = new Map(), pix = Math.round(W / 280);
  const proche = c => !!(im && im.list && im.list.some(x => x.c.set === c.set && String(x.c.num).slice(0, 2) === String(c.num).slice(0, 2)));
  let bon = null;
  try {
    await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789/' });
    for (const [rogne, penchee] of [[pix, 0], [pix, 1], [Math.round(pix * 0.6), 0], [0, 0]]) {
      if (!voix.size && penchee === 0 && rogne < pix) break; // rien lu deux fois de suite : ce n'est pas une Gem lisible
      for (const t of taches) {
        const o = image(t, rogne, penchee), c = o && gemCarte((await w.recognize(o)).data.text || ''); if (!c) continue;
        voix.set(c, (voix.get(c) || 0) + 1);
      }
      // deux numéros différents lus : le plus lu, seulement s'il a au moins deux voix d'avance
      const xs = [...voix].sort((a, b) => b[1] - a[1]);
      if (xs.length && xs[0][1] >= (proche(xs[0][0]) ? 2 : 3) && (!xs[1] || xs[0][1] - xs[1][1] >= 2)) { bon = xs[0][0]; break; }
    }
  } catch (e) { bon = null; } finally { try { await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }); } catch (e) { /* rien */ } }
  return bon;
}
async function scanCode(file, cands, opt) {
  const fonce = !!(opt && opt.fonce); // fonce : seulement la lecture en canal foncé, parmi toutes les cartes d'un set (jusqu'à 400)
  const zone = CODE_ZONES[GAME]; if (!zone || !cands || cands.length < 2 || cands.length > (fonce ? 400 : 60)) return null; // 23/12/2026 : la limite était de 12, le numéro du Dracaufeu 4/102 (14 éditions possibles) n'était donc jamais lu
  const motifs = cands.map(c => [c, codeMotif(c)]).filter(x => x[1]); if (motifs.length < 2) return null;
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const R = window.CallItRedresse; if (!R) return null;
  const souple = !!(opt && opt.souple);
  const url = URL.createObjectURL(file); let card = null;
  try {
    const img = await ld(url), d = R.detectCorners(img); let q = d && d.ok ? d.q : null;
    if (!q && R.findCard) { const f = R.findCard(img); if (f && f.score >= 0.7) q = souple ? debout(img, f.q) : f.q; }
    // carte trouvée trop courte (barre brillante prise pour le bas) : le numéro, en bas, serait coupé (empreinte.js)
    if (q && window.CallItEmpreinte && CallItEmpreinte.allonge) q = CallItEmpreinte.allonge(q, img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (q) card = await ld(R.warp(img, q, 0, 1400));
  } catch (e) { card = null; } finally { URL.revokeObjectURL(url); }
  if (!card) return null;
  // largeur de lecture : 1800 px par défaut ; « Scanner mon album » lit en 1200 px (2 fois plus rapide, 09/12/2026 : sur téléphone
  // la lecture à 1800 px dépassait souvent les 3 s permises, et les M2a n'étaient jamais départagées)
  const LW = (opt && opt.large) || 1800;
  const W = card.naturalWidth, H = card.naturalHeight;
  /* Pokémon : le code et le numéro sont en bas à gauche sur les cartes récentes (« M2a 070/193 »). Toute la bande du bas
     noyait ce petit texte dans le reste (illustrateur, © Nintendo) : Kirlia M2a 070/193 jamais lue (11/12/2026). On lit d'abord
     le coin bas gauche, agrandi, puis toute la bande (cartes anciennes : numéro en bas à droite). Essai sur photo simulée :
     coin « 070/193 » lu 3 fois sur 3, bande entière 0 fois sur 4. */
  /* Avant Soleil et Lune (2017), le numéro est en bas à DROITE (« 4/102 ») : ce coin d'abord pour ces cartes, en dernier pour les
     autres (Jérémie, 23/12/2026 : « faut toujours lire le numéro de la carte »). */
  const DROITE = [[0.5, 1, 0.9, 1, 0.5, ['6', '11']], [0.55, 1, 0.925, 0.975, 0.78, ['6', '7']], [0.72, 0.98, 0.93, 0.965, 0.5, ['7', '6']]];
  const vieux = PKM && !souple && String((cands[0].set || {}).date || '9') < '2017';
  const zones = souple && PKM ? [[0, 0.42, 0.935, 0.995, 1], [0, 0.55, 0.72, 1, 1], [0, 0.55, 0.72, 1, 1.5]] : PKM ? (z => vieux ? [...DROITE, ...z] : [...z, DROITE[0]])([[0, 0.42, 0.935, 0.995], [0, 0.5, 0.9, 1], [0, 1, zone[0], zone[1]]]) : [[0, 1, zone[0], zone[1]]];
  // opt.worker : un lecteur à part (« Scanner mon album » lit le code pendant que l'autre lecteur lit tout le texte)
  const w = opt && opt.worker ? await opt.worker() : await getOcr(); let found = null; const proches = new Map(), lusD = [];
  try {
    // 5e valeur d'une zone (souple) : lue aussi plus grand (× 1,5), le petit numéro sous un reflet se lit parfois mieux
    const fin = opt && opt.max ? performance.now() + opt.max : Infinity; // opt.max : temps permis (ms), la lecture en cours se termine
    for (const [x0, x1, y0, y1, gr, psms] of fonce ? [] : zones) {
      if (performance.now() > fin) break;
      const lw = Math.round(LW * (gr || 1)), c = document.createElement('canvas'), sw = (x1 - x0) * W, sh = (y1 - y0) * H, k = lw / sw;
      c.width = lw; c.height = Math.max(8, Math.round(sh * k));
      const g = c.getContext('2d'); g.drawImage(card, x0 * W, y0 * H, sw, sh, 0, 0, c.width, c.height);
      /* Gris = le canal le plus clair (max R, V, B) : un fond coloré (violet, rouge, bleu) reste clair et le texte noir ressort.
         (« gris + contraste » rendait le fond violet presque noir : M2a 070/193 illisible, 30/11/2026.) Puis on étire les niveaux. */
      const D = g.getImageData(0, 0, c.width, c.height), px = D.data, n = px.length / 4, L = new Uint8Array(n), hist = new Uint32Array(256);
      for (let i = 0; i < n; i++) { const v = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); L[i] = v; hist[v]++; }
      const pct = f => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= n * f) return v; } return 255; };
      const lo = pct(0.03), hi = Math.max(lo + 1, pct(0.9));
      for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (L[i] - lo) * 255 / (hi - lo))); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
      g.putImageData(D, 0, 0);
      for (const psm of psms || ['11', '6']) {
        await w.setParameters({ tessedit_pageseg_mode: psm });
        const raw = (await w.recognize(c)).data.text || '', T = codeNorm(raw);
        /* Avec la barre : « 4/102 » (Pokémon), chiffres mal lus corrigés, barre gardée. Les espaces autour de la barre sont
           retirés, les autres gardés : tout recoller faisait de « 070/193 ©2025 » « 070/1930025 », qui ne correspondait plus
           (même chose devant : « Rni0 070/193 » → « RN10070/193 »), 11/12/2026. */
        const TS = String(raw).toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ');
        let ok = motifs.filter(([, re]) => re.test(re.slash ? TS : T)).map(x => x[0]);
        if (psms) lusD.push(TS);
        /* Souple (quelques cartes déjà désignées par deux indices lus) : un chiffre mal lu est permis, si une seule carte est
           aussi proche. « 115/162 » de la Metagross en pochette (13/12/2026) se lisait « 115/164 » ou « K71715/162 ». */
        if (souple && !ok.length) {
          for (const c of cands) { const d = presque(c, TS); if (d < (proches.get(c) ?? 9)) proches.set(c, d); }
          const xs = [...proches].sort((a, b) => a[1] - b[1]);
          if (xs.length && xs[0][1] <= 1 && (!xs[1] || xs[1][1] > xs[0][1])) ok = [xs[0][0]];
        }
        if (ok.length === 1) { found = ok[0]; break; }
      }
      if (found) break;
    }
    /* Coin bas droit : la barre se lit parfois « 1 » ou « 7 » (« 41102 », « 47102 » pour 4/102) ou le petit numéro est mal lu mais
       pas le total (« 9/102 »). Entre des éditions au même dessin, un total qu'une seule d'elles porte suffit. */
    if (!found && lusD.length && !(opt && opt.strict)) {
      const seul = f => { const ok = cands.filter(c => /^\d+$/.test(String(c.numN || '')) && /^\d{2,3}$/.test(totN(c)) && lusD.some(t => f(c).test(t))); return ok.length === 1 ? ok[0] : null; };
      found = seul(c => new RegExp('(^|[^0-9])0*' + c.numN + '[17]' + totN(c) + '([^0-9]|$)')) || (opt && opt.total ? seul(c => new RegExp('[0-9]/' + totN(c) + '([^0-9]|$)')) : null);
    }
    /* Dernier essai (Pokémon) : gris = le canal le plus FONCÉ (min R, V, B), en bandes étroites (3 % de la hauteur de la carte)
       qui descendent sur le bas gauche, chacune lue seule en une ligne à 60 px de haut. Un numéro foncé cerné de blanc sous les
       reflets d'une pochette (Gem Pack « 0803/07 », 16/12/2026) disparaissait dans le canal clair (8 lu 5 ou 3) ; lu dans tout
       le coin, même en canal foncé, il restait illisible (« 0503707 ») ; seul dans sa bande, il est lu « 08037074 ».
       Seulement pour « fonce » (dessin faible, cartes du set de la session) : lu après les autres zones, une Gem 0605 simulée
       était prise pour 0603 (5 lu 3) alors que le dessin était net.
       Réglé sur cette seule photo. */
    const lire = async (c, psm) => {
      await w.setParameters({ tessedit_pageseg_mode: psm });
      const raw = (await w.recognize(c)).data.text || '', T = codeNorm(raw);
      const TS = String(raw).toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ');
      const ok = motifs.filter(([, re]) => re.test(re.slash ? TS : T)).map(x => x[0]);
      return ok.length === 1 ? ok[0] : null;
    };
    if (!found && PKM && fonce) for (const [x0, x1] of [[0.17, 0.38], [0.04, 0.3]]) {
      for (let y = 0.87; y <= 0.975 && !found; y += 0.012) {
        const sw = (x1 - x0) * W, sh = 0.03 * H, m2 = document.createElement('canvas'); m2.height = 60; m2.width = Math.round(sw * 60 / sh);
        const g = m2.getContext('2d'); g.drawImage(card, x0 * W, y * H, sw, sh, 0, 0, m2.width, m2.height);
        const D = g.getImageData(0, 0, m2.width, m2.height), px = D.data;
        for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = Math.min(px[i], px[i + 1], px[i + 2]);
        g.putImageData(D, 0, 0);
        found = await lire(m2, '7');
      }
      if (found) break;
    }
  } finally { try { await w.setParameters({ tessedit_pageseg_mode: '6' }); } catch (e) {} }
  return found;
}
// La photo en couleur, au plus 2000 px de côté, pour la lecture par l'IA (l'OCR, lui, lit une version grise)
function colorPhoto(file) {
  return new Promise(ok => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src); ok(cv.toDataURL('image/jpeg', 0.9));
    }; img.onerror = () => ok(null); img.src = URL.createObjectURL(file);
  });
}
/* Le texte lu (matchScan) et le dessin (empreinte.js, im) ensemble. Le dessin reconnaît la carte même quand le texte est
   illisible (reflet, carte penchée, petit numéro) ; le texte, lui, départage les réimpressions au même dessin (même carte dans
   un autre set ou une autre langue), que le dessin seul ne sépare pas. Carte sûre :
   - numéro et nom lus (comme avant) ;
   - ou dessin nettement plus proche que tout autre dessin (im.sure), et une seule carte a ce dessin, ou une seule de celles
     qui l'ont est aussi trouvée par le texte (numéro ou nom lu).
   Sinon : les cartes trouvées par les deux d'abord, puis celles du dessin, puis celles du texte. */
function fuseScan(m, im) {
  if (!im || !im.list.length) return m;
  const txt = new Set(m.results), numOk = c => (m.nums || []).some(([a]) => c.numN === a);
  // Cartes vues par les deux : d'abord celles dont le numéro est lu (« 4/102 » sépare Base Set, Base Set 2, Legendary Collection…
  // qui ont le même dessin), puis par ressemblance du dessin
  const imC = im.list.map(x => x.c), both = imC.filter(c => txt.has(c) || numOk(c)).sort((a, b) => numOk(b) - numOk(a));
  const out = (results, sure, langs) => ({ nums: m.nums, results: [...new Set(results)].slice(0, 30), sure, langs: langs || [], via: 'dessin', fort: m.fort, atk: m.atk });
  if (m.sure) { // le texte suffit ; le dessin ne fait que ranger les autres propositions
    if (!im.sure || im.group.includes(m.results[0])) return m;
    // Dessin presque identique à une carte, loin de toutes les autres : il l'emporte sur un nom lu (terrain de base Magic,
    // nom commun à plusieurs cartes). Seuils mesurés sur photos simulées (30/11/2026).
    if (im.best <= 24 && im.gap >= 16) return out([...im.group, m.results[0], ...m.results], im.group.length === 1, []);
    return { ...m, sure: false, results: [...new Set([m.results[0], ...im.group, ...m.results])].slice(0, 30) }; // le texte et le dessin ne disent pas la même carte
  }
  /* Dessin qui hésite, mais deux indices lus (nom, attaque rare, n° du Pokédex) ne laissent que quelques cartes : le dessin
     les compare une à une, chacune dans le cadre où elle ressemble le plus (Metagross italienne dans une pochette, 13/12/2026 :
     « Meteorpugno » et « 0376 » lus, deux Metagross possibles, la bonne à 50, l'autre loin). Sûre si elle est nettement devant. */
  if (!im.sure && m.fort && m.fort.length && window.CallItEmpreinte && CallItEmpreinte.proche) {
    const dd = CallItEmpreinte.proche(im, m.fort);
    if (dd && dd.size) {
      const xs = [...dd].sort((a, b) => a[1] - b[1]), [c0, d0] = xs[0];
      const meme = x => x === c0 || CallItEmpreinte.memeDessin(c0, x) === true;
      const autre = xs.find(([c]) => !meme(c)), grp = xs.filter(([c]) => meme(c)).map(([c]) => c);
      if (d0 <= CallItEmpreinte.SURE_MAX + 10 && (!autre || autre[1] - d0 >= FORT_ECART)) {
        const r = out([...grp, ...m.results, ...imC.slice(0, 6)], grp.length === 1, m.results[0] === c0 ? m.langs : []);
        r.via = 'texte+dessin'; r.fortD = d0; return r;
      }
    }
  }
  if (im.sure) {
    const g = im.group, gt = g.filter(c => txt.has(c) || numOk(c));
    // Un numéro lu qui va avec une autre carte trouvée par le texte, et pas avec celle du dessin : on ne tranche pas
    const conflict = c => (m.nums || []).length > 0 && !numOk(c) && m.results.some(o => o !== c && numOk(o));
    if (g.length === 1 && conflict(g[0])) return out([...m.results.filter(numOk), g[0], ...m.results], false);
    if (g.length === 1) return out([g[0], ...both, ...m.results, ...imC], true, m.results[0] === g[0] ? m.langs : []);
    if (gt.length === 1) return out([gt[0], ...g, ...m.results], true, m.results[0] === gt[0] ? m.langs : []);
    return out([...gt, ...g, ...both, ...m.results, ...imC.slice(0, 8)], false);
  }
  // Dessin pas sûr : la carte en tête du dessin et du texte à la fois, assez proche, suffit (pas si une autre carte a le même
  // score au texte : Base Set et Base Set 2 ont le même texte, seul le numéro les sépare)
  if (both.length && both[0] === imC[0] && im.best <= CallItEmpreinte.SURE_MAX + 10 && ((m.results[0] === imC[0] && !m.egal) || numOk(imC[0]))) return out([imC[0], ...both, ...m.results], true, m.results[0] === imC[0] ? m.langs : []);
  // Dessin trop loin de tout (im.weak) : il ne fait que ranger les cartes trouvées par le texte
  if (im.weak) return both.length ? { ...m, results: [...new Set([...both, ...m.results])].slice(0, 30) } : m;
  const close = im.list.filter(x => x.d <= im.best + 8).map(x => x.c).slice(0, 6);
  // Dessin flou et nom d'une attaque rare lu avec le nom de la carte : ces cartes passent devant celles du dessin
  const atk = m.atk ? m.results.filter(c => (m.atk.get(c) || 0) >= 3).slice(0, 3) : [];
  if (im.best > DESSIN_NET && atk.length) return out([...both, ...atk, ...close.slice(0, 4), ...m.results.slice(0, 4), ...close, ...m.results, ...imC.slice(0, 10)], false);
  /* Dessin flou (distance > 40 : reflet holo, carte tenue en main) : les 4 premières du texte lu viennent juste après les 4 du dessin.
     Sabrina's Gengar tenue en main (4/12/2026) : le texte lisait « Sabrina's Gengar », mais le nom n'était plus dans la liste. */
  if (im.best > DESSIN_NET && m.results.length) return out([...both, ...close.slice(0, 4), ...m.results.slice(0, 4), ...close, ...m.results, ...imC.slice(0, 10)], false);
  return out([...both, ...close, ...m.results, ...imC.slice(0, 10)], false);
}
const scanIaReady = () => !!(window.CallItIA && CallItIA.ready() && CallItIA.identify);
let scanFile = null; // la photo du dernier scan d'une carte : « Mesurer le centrage » la reprend telle quelle
// Dessin assez net pour répondre sans lire le texte : distance à la carte et écart avec toute autre illustration
const DESSIN_NET = 40, DESSIN_ECART = 16, DESSIN_DEVANT = 6, DESSIN_HOLO = 56, FORT_ECART = 10;
// Le lecteur de texte et l'index des dessins se préparent dès qu'un écran de scan s'ouvre, pas au premier scan
let scanPret = '';
function scanPrechauffe() {
  if (!/^#\/?(scanner|scan|live|ma-carte|recherche\?scan)/.test(location.hash) || scanPret === GAME) return;
  scanPret = GAME;
  const go = () => { try { getOcr().catch(() => {}); chargerAttaques(); if (GAME !== 'sport' && window.CallItEmpreinte) CallItEmpreinte.load().catch(() => {}); } catch (e) { /* rien */ } };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 500);
}
window.addEventListener('hashchange', scanPrechauffe); setTimeout(scanPrechauffe, 1500);
/* Le scan ne tourne jamais sans fin (Jérémie, 8/12/2026 : carte McDonald's 2026 d'un testeur, « ça scanne à l'infini ») :
   au bout de SCAN_MAX_MS, la lecture s'arrête et l'écran montre ce qu'elle a déjà trouvé, jamais comme « sûre » (« Laquelle
   est-ce ? »), ou « Aucune carte reconnue » avec la recherche par le nom et « Envoyer ce scan ». Rien n'est inventé : ce sont
   les cartes que le dessin ou le texte ont déjà proposées. Une lecture qui finit après coup est ignorée. */
const SCAN_MAX_MS = 10000, SCAN_IA_MAX_MS = 20000;
async function runScan(file, o) {
  scanFile = file;
  const run = scanState = { status: 'lecture', progress: 0, text: '', results: [], ...(o && o.reste ? { reste: true } : {}) };
  // o.reste : « Scanner une carte » (ma-carte.js) garde son écran ; la lecture se montre sur « Ma carte »
  if (o && o.reste) render(); else if (!location.hash.startsWith('#/recherche')) location.hash = '#/recherche?scan=1'; else render();
  let minuteur = 0;
  const lent = new Promise(ok => { minuteur = setTimeout(ok, SCAN_MAX_MS); });
  await Promise.race([runScanLecture(file, run), lent]);
  clearTimeout(minuteur);
  if (scanState !== run) return; // lecture finie à temps (ou fermée, ou une autre carte scannée)
  let photo = null;
  try { photo = await Promise.race([run.phP || colorPhoto(file), new Promise(ok => setTimeout(() => ok(null), 1500))]); } catch (e) { photo = null; }
  if (scanState !== run) return;
  // Numéro déjà lu (scanCode) quand le temps est écoulé : la carte est connue, la suite n'était que des vérifications
  if (run.lu) run.partiel = [run.lu, ...(run.partiel || []).filter(c => c !== run.lu)];
  scanState = { status: 'fini', lent: true, text: '', results: scanPlausibles((run.partiel || []).filter(Boolean), run.im, run.ctx || {}).slice(0, 30), nums: [], sure: !!run.lu && (run.vuFait || !scanTampons(run.lu).length), langs: [], photo, ...(run.reste ? { reste: true } : {}) };
  render();
  scanReleve('lent', scanState.results, 'lent');
  if (scanState.photo && !scanState.results.length && scanIaReady() && CallItIA.auto && CallItIA.auto()) scanIa();
}
async function runScanLecture(file, run) {
  let photo = null;
  let res;
  try {
    // Le dessin de la carte (empreinte.js) se compare pendant que le texte se lit
    /* Entonnoir (30/11/2026), du plus rapide au plus lent :
       1. le dessin (moins de 0,2 s) : une seule carte, très nette et loin de toutes les autres → réponse tout de suite ;
       2. même illustration dans plusieurs éditions → on lit seulement la petite zone du code (scanCode) ;
       3. sinon la lecture du texte de toute la carte, puis de plus près (scanCloser). */
    const imP = GAME !== 'sport' && window.CallItEmpreinte && CallItEmpreinte.on() ? CallItEmpreinte.match(file).catch(() => null) : Promise.resolve(null);
    const phP = run.phP = colorPhoto(file), im = await imP;
    if (im && im.list) run.partiel = im.list.map(x => x.c);
    const ctx = run.ctx = { garde: [], vus: [], nonVus: [] }; run.im = im;
    // Pendant la lecture du numéro et du texte : les images des autres éditions possibles sont comparées (rien à attendre)
    const memes = GAME === 'pkm' ? scanMemeDessin(im) : [], artP = (ctx.memes = memes, memes.length) ? scanAutresDessins(memes, scanSoeurs(memes)).then(x => { ctx.autres = x; }).catch(() => {}) : null;
    let text = '', ja = '', mt = { nums: [], results: [], sure: false, langs: [] }, m = null, codeVu = false;
    const avecCode = c => ({ nums: [], ...m, results: [...new Set([c, ...((m && m.results) || []), ...im.list.map(x => x.c)])].slice(0, 30), sure: true, langs: [], via: 'dessin' });
    /* La même carte existe dans une autre région (japonaise / occidentale) parmi les dessins proches : le dessin seul ne dit pas
       laquelle. Le Dracolosse Fossile français était pris pour la japonaise PMCG3 depuis que son empreinte existe (13/12/2026,
       japonaise à 24, anglaise à 44 : le texte français l'éloigne de l'image anglaise). On lit le code, puis le texte. */
    const autreRegion = im && im.sure && im.group.length === 1 ? im.list.slice(1, 6).map(x => x.c).filter(c => c.set && im.group[0].set && c.set.reg !== im.group[0].set.reg && memeCarte(c, im.group[0])) : [];
    // Gem Pack chinoise : son numéro se cherche d'abord, quel que soit le dessin (rien à lire sur les autres cartes)
    let gem = null; if (im && im.list) { try { gem = await scanGem(file, im); } catch (e) { gem = null; } }
    if (gem) { codeVu = true; m = avecCode(gem); ctx.garde = [gem]; ctx.memes = [gem]; run.lu = gem; }
    else if (im && im.sure && im.group.length === 1 && !autreRegion.length && im.best <= DESSIN_NET && im.gap >= DESSIN_ECART) {
      /* Dessin net : le numéro est lu quand même (23/12/2026), parmi cette carte et ses autres éditions. Pas lu en 1,5 s : le dessin
         décide, comme avant. */
      let c = null; const c0 = im.group[0], eds = [c0, ...scanSoeurs([c0]).filter(x => x.set && x.set.reg === c0.set.reg)];
      if (eds.length > 1) { try { c = await scanCode(file, eds, { max: 1500 }); } catch (e) { c = null; } }
      m = avecCode(c || c0); if (c) ctx.garde = [c];
    }
    else if (im && im.sure && (im.group.length > 1 || autreRegion.length) && scanState === run) {
      codeVu = true;
      if (autreRegion.length) im.group = [...im.group, ...autreRegion];
      try { const c = await scanCode(file, [...im.group, ...scanSoeurs(im.group)], { total: true }); if (c) { m = avecCode(c); ctx.garde = [c]; run.lu = c; } } catch (e) { /* lecture du texte ensuite */ }
    }
    photo = await phP;
    if (!m && scanState === run) {
      const [cv, w] = await Promise.all([prepImage(file), getOcr(), chargerAttaques()]);
      const { data } = await w.recognize(cv);
      text = data.text || ''; mt = matchScan(text); m = fuseScan(mt, im);
    }
    if (m) run.partiel = m.results;
    if (!m) m = fuseScan(mt, im);
    /* Pas sûre, mais les premières propositions sont la même carte dans plusieurs éditions (même Pokémon, même illustrateur) :
       leurs dessins sont presque identiques, alors le dessin n'est pas « sûr » et la lecture du code n'était jamais lancée.
       On lit tout de suite la petite zone du numéro en bas à gauche (Jérémie, 11/12/2026 : Kirlia M2a 070/193 proposée en 5e,
       derrière la promo M-P 067 et M1S 041/63, alors que « M2a 070/193 » était bien visible). */
    if (!m.sure && !codeVu && scanState === run) {
      const eds = scanEditions(m.results);
      if (eds.length >= 2) {
        codeVu = true;
        try { const c = await scanCode(file, eds); if (c) { m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'code' }; ctx.garde = [c]; run.lu = c; } } catch (e) { /* lecture du texte ensuite */ }
        // Code pas lu : la carte d'un set passe devant la promo au même dessin (comme « Scanner mon album », 06/12/2026)
        if (!m.sure) m = { ...m, results: scanPromoApres(m.results) };
        run.partiel = m.results;
      }
    }
    /* Dessin qui hésite, numéro pas encore cherché : il est lu quand même, parmi les 40 cartes les plus ressemblantes (23/12/2026,
       « faut toujours lire le numéro ; sur les japonaises et les GEM c'est ultra important »). Trouvé : cette carte passe devant,
       sans être « sûre » (le dessin ne la confirme pas). */
    let parNum = null;
    if (!m.sure && !codeVu && scanState === run && GAME === 'pkm' && im && im.list.length > 1) {
      codeVu = true;
      try { parNum = await scanCode(file, im.list.map(x => x.c), { max: 2500, strict: true }); } catch (e) { parNum = null; }
      if (parNum) { ctx.garde = [parNum]; run.partiel = [parNum, ...(run.partiel || []).filter(c => c !== parNum)]; }
    }
    // Pas sûre : 2e lecture, de plus près et en japonais (cartes japonaises, numéro trop petit, nom pas lu)
    if (!m.sure && scanState === run) {
      run.step = 2; run.progress = 0; render();
      try {
        const more = await scanCloser(file, run, text), m2 = more.m;
        // Toujours pas sûre : les cartes de la 2e lecture d'abord, puis celles de la 1re (aucune n'est perdue)
        if (m2 && m2.sure) mt = m2;
        else if (m2 && m2.results.length) mt = { ...m2, results: [...new Set([...m2.results, ...mt.results])].slice(0, 30) };
        m = fuseScan(mt, im); run.partiel = m.results;
        text += '\n' + more.text; ja = more.ja;
      } catch (e) { /* on garde la 1re lecture */ }
    }
    // Le dessin est sûr de l'illustration mais elle existe dans plusieurs éditions : on lit seulement la zone du code
    if (!m.sure && !codeVu && scanState === run && im && im.sure && im.group && im.group.length > 1) {
      try { const c = await scanCode(file, [...im.group, ...scanSoeurs(im.group)]); if (c) m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'dessin' }; } catch (e) { /* on garde le reste */ }
    }
    const shown = [text, ja].map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    // Pas sûre mais dessin sûr : ses éditions, puis les réimpressions sans image ; une édition dont le numéro est lu passe devant
    if (!m.sure && im && im.sure && im.group && im.group.length) {
      const eds = [...im.group, ...scanSoeurs(im.group)], lus = eds.filter(c => scanNumLu(c, text)); ctx.garde.push(...lus);
      m = { ...m, results: [...new Set([...lus, ...eds, ...m.results])].slice(0, 30) };
      if (lus.length === 1) m.sure = true, m.via = 'dessin';
      else {
        /* Numéro pas lu : la langue de la carte départage souvent (Noctali-ex anglaise 161 et japonaise 217 ont le même dessin).
           Beaucoup de mots en lettres latines lus sur la carte = carte occidentale ; des kana = japonaise (1/12/2026). */
        const lu = scanRegion(text, ja), pref = lu ? null : scanRegionPref(), reg = lu || (pref && pref.reg), dansReg = reg ? eds.filter(c => c.set && c.set.reg === reg) : [];
        // Texte pas lu : langue des cartes réglée (Japonais retiré = carte occidentale), sinon la langue choisie au dernier scan (devant, jamais « sûre »)
        if (dansReg.length === 1 && (lu || pref.sur) && im.best <= DESSIN_NET && im.gap >= DESSIN_ECART) m = { ...m, results: [dansReg[0], ...m.results.filter(x => x !== dansReg[0])], sure: true, via: 'dessin' };
        else { im.group = dansReg.length ? [...dansReg, ...eds.filter(c => !dansReg.includes(c))] : eds; if (dansReg.length) m = { ...m, results: [...new Set([...dansReg, ...m.results])].slice(0, 30) }; }
        run.region = (lu || (pref ? 'pref-' + reg : '?')) + ' ' + scanRegion.vu;
      }
    } else if (!m.sure && im && !im.weak && m.results.length) {
      // Dessin pas sûr : les éditions sans image des 2 premières cartes (Dracaufeu japonais du set de base…) dans les propositions
      const so = scanSoeurs(m.results.slice(0, 2));
      if (so.length) m = { ...m, results: [...new Set([...m.results.slice(0, 3), ...so.slice(0, 4), ...m.results])].slice(0, 30) };
    }
    /* Toujours pas sûre, langue pas lue : si la même carte existe dans l'autre langue parmi les 4 premières (même Pokémon, même
       illustrateur), celle de la langue préférée passe devant (réglages des langues, sinon le dernier choix ; 5/12/2026) */
    if (!m.sure && m.results.length > 1 && !scanRegion(text, ja)) {
      const pref = scanRegionPref(), c0 = m.results[0], j = pref && c0.set && c0.set.reg !== pref.reg ? m.results.slice(1, 4).findIndex(c => c.set && c.set.reg === pref.reg && memeCarte(c, c0)) : -1;
      if (j >= 0) { const c = m.results[j + 1]; m = { ...m, results: [c, ...m.results.filter(x => x !== c)] }; }
    }
    /* Toujours pas sûre, mais la 1re carte du dessin est nettement devant la 2e (même un autre set ou une autre langue au même
       dessin : leurs empreintes diffèrent par le cadre et le texte) : on la prend. Mesuré le 1/12/2026 sur 150 photos simulées :
       écart ≥ 6 et distance ≤ 40 → 94 cartes choisies, 0 erreur (écart ≥ 2 : 4 erreurs). */
    if (!m.sure && im && im.how === 'carte' && im.list.length > 1 && m.results[0] === im.list[0].c && im.list[0].d <= DESSIN_NET && im.list[1].d - im.list[0].d >= DESSIN_DEVANT) m = { ...m, sure: true, via: 'dessin' };
    /* Toujours pas sûre (reflets holo : dessin ressemblant mais au-delà de 40, texte abîmé ; Feunard V full art, 20/12/2026) :
       le dessin le plus proche est nettement devant tout AUTRE dessin, une attaque propre à cette carte est lue sur la photo, et
       la langue lue ne laisse qu'une carte parmi celles qui ont ce dessin (l'anglaise et la japonaise ont le même). */
    if (!m.sure && im && im.list.length > 1 && im.gap >= DESSIN_DEVANT && im.best <= DESSIN_HOLO && m.atk && im.group) {
      const lu = scanRegion(text, ja), g = lu ? im.group.filter(c => c.set && c.set.reg === lu) : [], c = g.length === 1 ? g[0] : null;
      if (c && (m.atk.get(c) || 0) >= 3) m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'dessin' };
    }
    /* Toujours pas sûre (20/12/2026, Feunard V full art : selon l'appareil, les reflets donnent un autre texte et un autre
       classement des dessins) : on VÉRIFIE les premières propositions une à une, en cherchant l'image officielle de chacune
       dans la photo (contour-ref.js : points d'accord puis ressemblance de la carte remise à plat). La bonne carte sort à
       0,6 – 0,9, les autres ne sont pas trouvées du tout. Une seule trouvée = c'est elle ; plusieurs (même dessin dans
       deux sets) = elles passent devant, sans choisir. */
    if (!m.sure && scanState === run && window.CallItContourRef && (m.results.length || (im && im.list.length))) {
      try {
        const cands = [...new Set([...m.results.slice(0, 3), ...((im && im.list) || []).slice(0, 4).map(x => x.c), ...((im && im.group) || []).slice(0, 2)])].filter(c => c && c.key).slice(0, 6);
        const charge = (src, co) => new Promise((ok, ko) => { const i = new Image(); if (co) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = src; });
        const u = URL.createObjectURL(file); let ph = null; try { ph = await charge(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
        const vus = [];
        for (const c of cands) {
          if (scanState !== run) break;
          let ref = null; try { const l = imgOrder(c, prefLang(c))[0]; ref = l && await charge(imgUrl(c, l, 'high'), true); } catch (e) { ref = null; }
          if (!ref) continue;
          await new Promise(r => setTimeout(r, 0)); // l'écran respire entre deux cartes
          let r = null; try { r = CallItContourRef.trouver(ph, ref); } catch (e) { r = null; }
          (r && r.s >= 0.6 ? vus : ctx.nonVus).push(c);
        }
        if (vus.length === 1) m = { ...m, results: [vus[0], ...m.results.filter(x => x !== vus[0])].slice(0, 30), sure: true, via: 'dessin' };
        else if (vus.length > 1) m = { ...m, results: [...new Set([...vus, ...m.results])].slice(0, 30) };
        ctx.vus = vus; run.verif = vus.length + '/' + cands.length;
      } catch (e) { /* on garde les propositions */ }
    }
    /* Tampon anniversaire (30/11/2026) : les « Collection Classique » (Célébrations 25 ans, 30ᵉ Anniversaire) gardent le dessin
       et le numéro de l'originale (Lugia Aquapolis 149/147) ; seul le tampon Pikachu (joues « 25 » / « 30 ») les sépare */
    let tpEd = 0;
    const tp = m.results.length ? [...new Set([m.results[0], ...((im && im.sure && im.group) || [])].flatMap(scanTampons))] : [];
    // Pas sûre, réimpression anniversaire en tête (même texte que l'originale) : sans tampon vu, l'originale passe devant (4/12/2026)
    const estTp = c => c && c.set && TAMPON_SETS.has(c.set.id), topTp = GAME === 'pkm' && !m.sure && estTp(m.results[0]) && m.results.some(x => !estTp(x));
    if ((tp.length || topTp) && scanState === run && window.CallItTampon) {
      let vu = null; try { vu = await CallItTampon.vu(file); } catch (e) { vu = null; } run.vuTp = vu; run.vuFait = true;
      if (topTp && !(vu && vu.score >= 1)) {
        let o = m.results.filter(x => !estTp(x));
        const pref = !scanRegion(text, ja) && scanRegionPref(), o1 = pref && o[0].set.reg !== pref.reg && o.slice(1, 4).find(c => c.set && c.set.reg === pref.reg && memeCarte(c, o[0]));
        if (o1) o = [o1, ...o.filter(x => x !== o1)]; // même carte dans la langue préférée (texte pas lu)
        m = { ...m, results: [o[0], ...m.results.filter(estTp), ...o.slice(1)] };
      }
      else if (topTp) {
        // Tampon vu : la réimpression reste devant ; une seule réimpression anniversaire proposée et carte occidentale (texte en
        // lettres latines, pas de kana) : sûre (Lugia 30 ans en toploader, 4/12/2026)
        const reg = scanRegion(text, ja), [, mots, kana] = String(scanRegion.vu).split('/').map(Number);
        const tps = m.results.filter(estTp), ouest = reg === 'en' || (!reg && ((mots >= 8 && kana < SCAN_KANA) || (!kana && mots >= 3 && (WEST_WORDS.test(norm(text)) || String(ja || '').trim() || attaqueLue(tps[0], text)))));
        // (sans aucun kana : mot « Weakness », « Faiblesse »… lu, lecteur japonais passé sans en voir un seul, ou nom d'une attaque de la carte lu en lettres latines)
        if (tps.length === 1 && ouest && tps[0].set.reg === 'en') m = { ...m, results: [tps[0], ...m.results.filter(x => x !== tps[0])], sure: true, via: m.via || 'dessin' };
      }
      else if (vu && vu.score >= 1) { m = { ...m, results: [...tp, ...m.results.filter(x => !tp.includes(x))].slice(0, 30), sure: tp.length === 1, via: m.via || 'dessin' }; if (tp.length > 1) tpEd = tp.length; }
      else if (m.sure) m = { ...m, results: [...new Set([m.results[0], ...tp, ...m.results])].slice(0, 30) }; // pas de tampon vu : l'originale, la réimpression juste après
    }
    /* 25 ou 30 ans ? (21/12/2026, Jérémie : « pq il choisit les 25 alors que c'est écrit 30 dans le pikachu ».) La carte en tête
       est une réimpression anniversaire qui existe aussi dans l'autre Collection Classique (Dracaufeu) : mêmes dessin, texte et
       numéro. On lit les chiffres des joues du tampon (tampon.js quelAn). Lus : la bonne passe devant. Pas lisibles (photo trop
       petite, tampon pas vu) : les deux sont proposées, à choisir, au lieu d'en affirmer une. */
    if (GAME === 'pkm' && estTp(m.results[0]) && scanState === run && window.CallItTampon && CallItTampon.quelAn) {
      const top = m.results[0], fr = tamponFreres(top);
      if (fr.length) {
        if (!run.vuFait) { try { run.vuTp = await CallItTampon.vu(file); } catch (e) { run.vuTp = null; } run.vuFait = true; }
        let an = null; try { an = CallItTampon.quelAn(run.vuTp); } catch (e) { an = null; }
        const de = c => c.set.id === 'cel25cc' ? 25 : 30, bon = an && an.an ? [top, ...fr].find(c => de(c) === an.an) : null;
        if (bon) { m = { ...m, results: [bon, ...m.results.filter(x => x !== bon)], sure: m.sure || !!tpEd }; tpEd = 0; }
        else { m = { ...m, results: [top, ...fr, ...m.results.filter(x => x !== top && !fr.includes(x))], sure: false }; tpEd = 1 + fr.length; }
        run.an = an ? an.an + ' ' + an.s25.toFixed(2) + '/' + an.s30.toFixed(2) : '';
      }
    }
    /* Prise pour la japonaise alors que le texte est occidental (22/12/2026, Mega-Airmure-ex italienne donnée « M3 099 » : même
       dessin, numéro de la carte voisine lu dans la pochette) : la même carte occidentale prend sa place, si une seule l'a. */
    if (PKM && m.sure && m.results[0] && m.results[0].set.reg === 'ja' && text.trim()) {
      const c0 = m.results[0], xs = [...new Set([...m.results, ...((im && im.list) || []).map(x => x.c)])].filter(c => c.set && c.set.reg === 'en' && memeCarte(c, c0));
      if (xs.length && (langueTexte(text) || xs.some(c => attaqueOuest(c, text)))) m = { ...m, results: [...xs, ...m.results.filter(x => !xs.includes(x))], sure: xs.length === 1 };
    }
    /* Holo ou non (22/12/2026, Ectoplasma Fossile italien 5/62 donné « 20/62 ») : dans ces sets, la même carte existe en holo et en
       non holo, même illustration, même texte ; le dessin seul prenait l'une des deux au hasard. Le numéro tranche ; pas lu
       (petite photo), on ne choisit pas : les deux sont proposées. */
    let jumelles = 0;
    if (m.sure && m.results[0] && scanState === run) {
      const c0 = m.results[0], duo = scanJumelles(c0);
      if (duo.length > 1 && !(m.nums || []).some(([a]) => duo.some(c => c.numN === a)) && duo.filter(c => scanNumLu(c, text)).length !== 1) {
        let c = null; try { c = await scanCode(file, duo); } catch (e) { c = null; }
        if (c) m = { ...m, results: [c, ...m.results.filter(x => x !== c)] };
        else { m = { ...m, results: [...duo, ...m.results.filter(x => !duo.includes(x))], sure: false }; jumelles = duo.length; }
      }
    }
    /* Gem Pack chinois : 5 ou 6 versions au même dessin (0901, 0903…), seul le numéro les sépare. Pas lu : on ne choisit pas à la
       place de l'utilisateur, les versions sont proposées (23/12/2026 : une 0903 en pochette était donnée 0901). */
    if (m.sure && !ctx.garde.length && m.results.length > 1 && m.results[0].tot && /^\d{4}$/.test(String(m.results[0].num || '')) && !scanNumLu(m.results[0], text)) m = { ...m, sure: false };
    /* Langue de l'exemplaire : carte trouvée au dessin seul (texte pas lu) et imprimée en plusieurs langues → on lit le texte
       pour ses attaques (« Destructive Roar » → anglais). Jérémie, 07/12/2026 : « c'est à moi de cliquer c'est débile ». */
    let langue = '';
    if (m.sure && m.results[0] && (m.results[0].langs.length > 1 || (m.results[0].set.reg === 'en' && text.trim())) && scanState === run) {
      // Au Scanner, la carte s'affiche tout de suite : sa langue est lue ensuite (langueChoisie, scanner-carte.js) (23/12/2026)
      if (!text.trim() && !run.reste) try { const [cv, w] = await Promise.all([prepImage(file), getOcr(), chargerAttaques()]); text = (await w.recognize(cv)).data.text || ''; } catch (e) { /* sans texte : langue non trouvée */ }
      langue = langueLue(m.results[0], text);
    }
    if (!m.sure) m = { ...m, results: scanPromoApres(m.results) };
    if (parNum && !m.sure) m = { ...m, results: [parNum, ...m.results.filter(c => c !== parNum)] };
    // Les cartes impossibles sont retirées, la carte sûre et les éditions à départager gardées
    if (artP && !m.sure) await Promise.race([artP, new Promise(ok => setTimeout(ok, 1500))]);
    ctx.reg = scanRegion(text, ja) || (langueTexte(text) ? 'en' : '');
    ctx.sansTampon = !!(run.vuFait && im && im.how === 'carte' && !(run.vuTp && run.vuTp.score >= 0.7));
    ctx.garde.push(...(m.sure ? [m.results[0]] : []), ...m.results.slice(0, jumelles || tpEd || 0));
    m = { ...m, results: scanPlausibles(m.results, im, ctx) };
    res = { status: 'fini', text: shown.map(x => x.slice(0, 200)).join(' · '), results: m.results, nums: m.nums, sure: m.sure, langs: langue ? [langue] : m.langs, langue, texte: text.slice(0, 4000), via: m.via, photo, ...(run.reste ? { reste: true } : {}),
      // Dessin sûr mais même illustration dans plusieurs éditions, code pas lu : on ne propose que ces éditions
      ...(!m.sure && im && im.sure && im.group && im.group.length > 1 ? { editions: Math.min(im.group.length, m.results.length) } : {}) };
    res.read = { text, nums: m.nums }; // pour les points à vérifier (scanCheck)
    if (run.region) res.region = run.region;
    if (jumelles) res.editions = jumelles, res.jumelles = true;
    if (tpEd) res.editions = tpEd, res.tampon = true; // tampon vu, plusieurs anniversaires possibles (Dracaufeu 25 et 30 ans)
    /* Tampon « Edition 1 » (4/12/2026), à gauche sous l'illustration, cherché seulement si la 1re carte proposée existe en
       1re édition (la même carte : même nom, ou même Pokémon et même illustrateur). Vu : la version 1re édition de cette carte
       passe devant (Dracaufeu : Set de Base oui, Base Set 2 et Legendary Collection non). Une seule : sûre.
       Avant le 12/12/2026, toutes les cartes 1re édition de la liste passaient devant, même d'un autre Pokémon : un faux tampon
       vu sur une Crapustule moderne (illustration chargée) mettait Noctali ★VS en tête, « Carte reconnue ». */
    const ed1C = PKM ? scanEd1Cartes(res.results || []) : [];
    if (ed1C.length && !res.tampon && window.CallItTampon && CallItTampon.ed1 && scanState === run) {
      let e1 = null; try { e1 = await CallItTampon.ed1(file); } catch (e) { e1 = null; }
      if (e1 && e1.score >= CallItTampon.ED1_MIN) {
        if (!res.sure && !res.jumelles && ed1C.length === 1) { res.sure = true; res.via = res.via || 'dessin'; delete res.editions; }
        res.results = [...new Set([...ed1C, ...res.results])];
        if (res.results[0].f & 2) res.ed1 = res.results[0].key;
      }
    }
  } catch (e) { res = { status: 'erreur', text: String(e && e.message || e), photo, ...(run.reste ? { reste: true } : {}) }; }
  if (scanState !== run) return; // fermé, ou une autre carte scannée entre-temps
  scanState = res; render();
  scanReleve(res.status === 'erreur' ? 'erreur' : res.sure && res.results.length ? 'sure' : res.results.length ? 'propose' : 'rien', res.results, res.via);
  // Rien de reconnu (ou lecture ratée) : l'IA prend le relais tout de suite, seulement si ses lectures ne sont pas comptées
  // (clé de l'appareil). Avec les lectures offertes, le bouton « Lire la carte » attend un geste de l'utilisateur.
  if (scanState && scanState.photo && !(scanState.results || []).length && scanIaReady() && CallItIA.auto && CallItIA.auto()) scanIa();
}
// Lecture par l'IA de la photo du scan : remplace les propositions de la lecture gratuite
async function scanIa() {
  const st0 = scanState; if (!st0 || !st0.photo || !scanIaReady()) return;
  const run = scanState = Object.assign({}, st0, { status: 'ia' }); render();
  // L'IA non plus ne tourne pas sans fin : au bout de SCAN_IA_MAX_MS, on rend la main avec un mot (8/12/2026)
  let minuteur = 0;
  const r = await Promise.race([CallItIA.identify(st0.photo).catch(e => ({ err: tr('La lecture n’a pas marché. Réessaie, ou cherche la carte par son nom.') })),
    new Promise(ok => { minuteur = setTimeout(() => ok({ err: tr('La lecture prend trop de temps. Réessaie, ou cherche la carte par son nom.'), lent: true }), SCAN_IA_MAX_MS); })]);
  clearTimeout(minuteur);
  if (scanState !== run) return; // fermé, ou une autre carte scannée entre-temps
  if (r.err) scanState = Object.assign({}, st0, { status: 'fini', iaErr: r.err });
  else if (r.none) scanState = Object.assign({}, st0, { status: 'fini', via: 'ia', results: [], sure: false, iaNone: r.none });
  else scanState = Object.assign({}, st0, { status: 'fini', via: 'ia', results: r.results, sure: r.sure, langs: r.lang ? [r.lang] : [], ia: r });
  render();
  const fin = scanState;
  scanReleve(r.lent ? 'lent' : r.err ? 'erreur' : r.none ? 'rien-' + String(r.none).replace(/[^a-z]/g, '').slice(0, 12) : fin.sure && fin.results.length ? 'sure' : fin.results.length ? 'propose' : 'rien', fin.results, 'ia');
}
/* Relevé anonyme de chaque scan (30/11/2026, demandé par Jérémie) : ce que le scanner a vu, pour savoir quelles cartes il
   reconnaît mal. Un événement GoatCounter, sans photo, sans texte lu et sans compte : scan/<résultat>/<lecture>/<cartes>.
   Résultat : sure (reconnue), propose (pas sûre, cartes proposées), rien, erreur, choisie (la carte touchée par la personne
   après un scan pas sûr). Lecture : texte, dessin, ia… Cartes : les 3 premières proposées, par leur clé (en:ex14:100). */
function scanReleve(quoi, cartes, via) {
  try {
    if (!window.goatcounter || !window.goatcounter.count) return;
    const k = (cartes || []).map(c => c && (c.key || c)).filter(x => typeof x === 'string' && x).slice(0, 3).map(encodeURIComponent).join('+');
    const v = String(via || 'texte').replace(/[^a-z]/g, '').slice(0, 12) || 'texte';
    window.goatcounter.count({ path: ('scan/' + quoi + '/' + v + (k ? '/' + k : '')).slice(0, 300), title: '', event: true });
  } catch (e) { /* rien */ }
}
// Après un scan pas sûr (ou une carte reconnue mais « Ce n’est pas elle ? ») : la carte que la personne touche
let scanChoixVu = null;
// (choisie : parmi les cartes proposées ; cherchee : trouvée avec la recherche par nom de « Ma carte »)
function scanChoisie(key, cherchee) {
  const st = scanState; if (!st || st.status !== 'fini' || !key || scanChoixVu === st) return;
  if (st.sure && st.results && st.results[0] && st.results[0].key === key) return;
  scanChoixVu = st; scanReleve(cherchee ? 'cherchee' : 'choisie', [key], st.via);
  const c = BYKEY.get(key); if (c && c.set && (c.set.reg === 'en' || c.set.reg === 'ja')) try { localStorage.setItem('scanRegion', c.set.reg); } catch (e) {}
}
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a.scan-tile, button.mc-tile[data-key], button[data-act="agcard"]'); if (!a) return;
  const cherchee = a.dataset.act === 'agcard'; if (cherchee && !(scanState && scanState.reste && /^#\/?ma-carte/.test(location.hash))) return;
  const key = a.dataset.key || decodeURIComponent((a.getAttribute('href') || '').replace(/^#\/carte\//, ''));
  scanChoisie(key, cherchee);
}, true);
function scanPanel() {
  // Lecture faite par « Scanner une carte » (reste: true) : elle reste sur le Scanner, la Recherche ne la reprend pas (20/12/2026)
  if (!scanState || scanState.reste) return '';
  const st = scanState, done = st.status === 'fini';
  const ph = st.photo ? `<img class="scan-ph" src="${st.photo}" alt="${esc(tr('Ta photo'))}">` : '';
  let msg = '';
  if (st.status === 'lecture') msg = `<div class="sub">${st.step === 2 ? F('Lecture de plus près… (un peu plus longue la première fois)') : F('Lecture de la carte… (quelques secondes la première fois)')}</div><div class="lect-scan">${lectJauge()}</div>`;
  else if (st.status === 'ia') msg = `<div class="sub">${esc(tr('Lecture de la carte…'))}</div>`;
  else if (st.via === 'ia' && st.iaNone) msg = `<div class="sub">${esc(tr(st.iaNone === 'dos' ? 'C’est le dos de la carte : photographie la face.' : st.iaNone === 'scelle' ? 'C’est un produit scellé : cherche-le dans l’onglet Scellés.' : 'Aucune carte trouvée sur cette photo. Reprends-la plus nette, la carte en entier.'))}</div>`;
  else if (st.status === 'erreur') msg = `<div class="sub">${F('La lecture n’a pas marché. Réessaie avec une photo plus nette, ou tape le nom.')}</div>`;
  else if (!st.results.length) msg = oupsBloc(F('Aucune carte reconnue'), `<span class="sub">${F('Cadre la carte bien à plat, avec le numéro en bas (par exemple 65/82) net et lisible.')}</span>`);
  // Ce que l'IA a vu et qui change la cote, et le bouton pour lui demander quand la lecture gratuite n'est pas sûre
  const ia = st.via === 'ia' && st.ia;
  const iaNotes = ia ? [st.sure ? '' : tr('Vérifie que c’est la bonne version.'), ia.reverse ? tr('Version reverse vue sur la photo : choisis « Reverse » dans la fiche pour sa cote.') : '', ia.edition1 ? tr('Tampon « Edition 1 » vu sur la photo.') : '', ia.tampon ? F('Tampon vu sur la photo : {0}. La cote affichée est celle de la carte sans tampon.', ia.tampon) : '', ia.cartes >= 2 ? tr('Plusieurs cartes sur la photo : seule la plus visible est lue. Pour un lot, utilise le Mode Live.') : ''].filter(Boolean) : [];
  const iaLeft = scanIaReady() && CallItIA.compte ? CallItIA.compte() : ''; // « Lectures restantes : 28 sur 30 »
  const iaBtn = done && st.photo && st.via !== 'ia' && !st.sure && scanIaReady() ? `<div class="row scan-iarow"><button class="btn small primary" data-act="scania">✦ ${esc(tr('Lire la carte'))}</button>${iaLeft ? `<span class="small">${esc(iaLeft)}</span>` : ''}</div>` : '';
  const notes = (st.iaErr ? `<div class="small">${esc(st.iaErr)}</div>` : '') + (iaNotes.length ? `<div class="small scan-ianotes">${iaNotes.map(esc).join('<br>')}</div>` : '');
  const tile = c => { const p = price(c); return `<a class="scan-tile" href="#/carte/${encodeURIComponent(c.key)}"><span class="scan-art">${cimg(c)}</span><b>${esc(cardName(c))}</b><span class="small">${ed1 ? `<b>${esc(numLabel(c))}</b> · ${esc(setName(c.set))}` : `${esc(setName(c.set))} · ${esc(numLabel(c))}`}</span><span class="small num">${p != null ? eurC(p) : '—'}</span></a>`; };
  const ed1 = st.editions > 1; // éditions au même dessin : le numéro imprimé d'abord, c'est lui qu'on compare
  const head = `<div class="between scan-head"><b class="scan-title">${esc(tr(done && st.sure && st.results.length ? 'Carte reconnue' : done && st.results.length ? (st.editions > 1 ? 'Quelle édition ?' : 'Laquelle est-ce ?') : 'Scan de carte'))}</b><button class="iconbtn" data-act="scanclose" aria-label="${esc(tr('Fermer'))}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  const again = st.status !== 'lecture' && st.status !== 'ia' ? `<button class="btn small" data-act="scanagain">${icon('camera', 16)} ${F('Scanner une autre carte')}</button>` : '';
  const txt = st.text ? `<details class="small scan-txt"><summary>${F('Texte lu')}</summary>${esc(st.text)}</details>` : '';
  let body;
  if (done && st.sure && st.results.length) {
    // Carte reconnue : ta photo et la carte côte à côte, sa cote, et ce qu'on peut faire avec la même photo
    const c = st.results[0], p = price(c), low = pf(c, 'low'), k = encodeURIComponent(c.key);
    const check = st.read && st.via !== 'dessin' ? scanCheck(st.read.text, st.read.nums, c) : '';
    const rest = st.results.slice(1, 9);
    body = `<div class="scan-hero"><div class="scan-pics">${ph}<span class="scan-art">${cimg(c, { big: true, eager: true })}</span></div>
      <div class="scan-info"><div><div class="scan-name">${esc(cardName(c))}</div><div class="small">${esc(setName(c.set))} · ${esc(numLabel(c))} · ${esc(year(c.set))}</div></div>
      <div class="scan-px"><b class="num">${p != null ? eurC(p) : '—'}</b><span class="small">${p != null ? (low > 0 ? F('dès') + ' ' + eur(low) : F('cote Cardmarket')) : F('pas de cote')}</span></div>
      ${colExtra('scanAdd', st)}
      <div class="row scan-acts"><a class="btn small" href="#/carte/${k}">${F('Voir la fiche')}</a>${scanFile ? `<button class="btn small" data-act="scanana">✦ ${F('Analyser son état')}</button><button class="btn small" data-act="scanctr">${icon('ruler', 16)} ${F('Mesurer le centrage')}</button>` : ''}</div>
      ${check}${notes}</div></div>
      ${rest.length ? `<details class="scan-more"><summary>${F('Ce n’est pas elle ?')}</summary><div class="scan-tiles">${rest.map(tile).join('')}</div>${iaBtn}${scanEnvoiBtn()}${txt}</details>` : iaBtn + txt}`;
  } else if (done && st.results.length) {
    // Pas sûre : ta photo à côté des cartes possibles, la plus probable d'abord.
    // Même dessin dans plusieurs éditions (30/11/2026) : seulement ces éditions, avec le set et le numéro à comparer
    const ed = st.editions && st.editions > 1, liste = ed ? st.results.slice(0, Math.min(st.editions, 12)) : st.results.slice(0, 8);
    body = `<div class="scan-pick">${ph ? `<div class="scan-pics">${ph}</div>` : ''}<div class="stack" style="gap:10px;min-width:0"><div class="small">${ed ? (st.tampon ? F('Tampon anniversaire vu sur ta carte. Regarde le chiffre dans les joues du Pikachu, 25 ou 30, puis touche la bonne.') : F('Même illustration dans {0} éditions. Compare le set et le numéro imprimés sur ta carte, puis touche la bonne.', st.editions)) : F('Les plus probables d’abord. Touche la bonne carte.')}</div><div class="scan-tiles">${liste.map(tile).join('')}</div>${notes}${iaBtn}${st.photo ? scanEnvoiBtn() : ''}</div></div>`;
  } else {
    body = `<div class="scan-pick">${ph ? `<div class="scan-pics">${ph}</div>` : ''}<div class="stack" style="gap:10px;min-width:0">${msg}${notes}${iaBtn}${done && st.photo ? scanEnvoiBtn() : ''}</div></div>`;
  }
  return `<div class="pad" style="margin-top:12px"><div class="panel stack scan-res" style="gap:14px">${head}${body}
  ${done && st.sure && st.results.length ? '' : txt}
  ${again ? `<div class="row scan-foot">${again}</div>` : ''}</div></div>`;
}

/* ---------- Produits scellés (catalogue et cotes Cardmarket, data/sealed.json mis à jour chaque lundi) ---------- */
let SEALED = null, sealedLoading = null;
let sealedCol = cleanList(load('sealed', []), 'sealed'); // [{id, pid, lang, qty, paid, cur, date, note}]
const saveSealed = () => { save('sealed', sealedCol); syncSoon(); };
// Tous les produits scellés de la base sont Pokémon : ils ne comptent que dans cette collection
// (avant le 24/12/2026, une collection One Piece sans aucune carte valait le prix des scellés Pokémon)
const mesScelles = () => (PKM ? sealedCol : []);
const CAT_FR = { 'Pokémon Booster': 'Boosters', 'Pokémon Display': 'Displays', 'Pokémon Elite Trainer Boxes': 'ETB', 'Pokémon Box Set': 'Coffrets', 'Pokémon Tins': 'Tins', 'Pokémon Blisters': 'Blisters', 'Pokémon Theme Decks': 'Decks', 'Pokémon Trainer Kits': 'Kits dresseur', 'Pokémon Lot': 'Lots', 'PCG Set': 'Sets complets' };
const SEAL_ASIA = /\b(japanese|jp|chinese|korean|thai|indonesian|simplified|traditional)\b|^(cs|csv|cbb)\d/i;
function loadSealed() {
  if (SEALED || sealedLoading) return sealedLoading;
  sealedLoading = Promise.all([fetch('data/sealed.json').then(r => r.json()), loadPricesPlus()]).then(([j, pp]) => {
    const items = j.items.map(([id, name, ci, added, low, trend]) => {
      if (pp && pp.has(id)) { low = pp.get(id, 'low') || null; trend = pp.get(id, 'trend') || null; } // prix du jour
      const cat = j.cats[ci]; const asia = SEAL_ASIA.test(name);
      return { id, name, cat, catFr: CAT_FR[cat] || cat.replace(/^Pokémon /, ''), added, low, trend, asia, hay: norm(name + ' ' + (CAT_FR[cat] || '')) };
    });
    SEALED = { generated: (pp && pp.guide) || j.generated, items, byId: new Map(items.map(x => [x.id, x])) }; render();
  }).catch(() => { sealedLoading = null; toast('Impossible de charger les produits scellés'); });
  return sealedLoading;
}
const sPrice = x => (x.trend > COTE.ARTEFACT && x.trend) || x.low || null; // 0,02 : tendance que Cardmarket affiche quand il n'en calcule pas
const sealedLangs = x => LANGS.map(l => l[0]).filter(l => x.asia ? ASIA.has(l) : !ASIA.has(l) && l !== 'es-mx' && l !== 'pt-br' && LANG[l]);
// Petits dessins par type de produit (quand on n'a pas le logo de l'extension)
const SEAL_SVG = {
  Boosters: '<path d="M7 3h10l1 2-1 1v12l1 1-1 2H7l-1-2 1-1V6L6 5z"/><path d="M9 9h6M9 12h6"/>',
  Displays: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M6 7V4h12v3M7 10v6M10 10v6M13 10v6M16 10v6"/>',
  ETB: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M10 9v4h4V9"/>',
  Coffrets: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M9 6v14"/>',
  Tins: '<rect x="4" y="6" width="16" height="13" rx="3"/><path d="M4 10h16M9 3h6"/>',
  Blisters: '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="7" width="8" height="10" rx="1.5"/><circle cx="12" cy="5" r=".8"/>',
  Decks: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M4 7v11M20 7v11"/>',
};
const SEAL_ICON = (cat, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SEAL_SVG[cat] || SEAL_SVG.Coffrets}</svg>`;
// Logo de l'extension (images libres de TCGdex) : on reconnaît le nom de l'extension dans le nom du produit
let SEAL_SETS = null;
function sealSet(x) {
  if (x.set !== undefined) return x.set;
  if (!DB || !DB.sets || !PKM) return null;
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
  [/\bBuild & Battle Box\b/i, 'Coffret Build & Battle'], [/\bTheme Deck\b/i, 'Deck à thème'], [/\bPremium Collection\b/i, 'Collection Premium'], [/\bGift Box\b/i, 'Coffret cadeau'], [/\bEmpty Tin\b/i, 'Tin vide'], [/\((\d+) Cards\)/i, '($1 cartes)']];
const SEAL_DEVANT = /^(Carton de .+|Display de coffrets Build & Battle|Display Enhanced|Display|Coffret Dresseur d’Élite Pokémon Center|Coffret Dresseur d’Élite|Bundle de boosters|Booster sous blister|Coffret Build & Battle|Booster|Blister|Tin|Bundle)$/;
function sealNom(x, nom) {
  if (!x) return nom || '';
  let n = nom || x.name, loc = '';
  const st = sealSet(x), en = st && st.name && st.name.en;
  if (en) { const l = setName(st), i = n.toLowerCase().indexOf(en.toLowerCase()); if (i >= 0 && l) { loc = l; n = n.slice(0, i) + l + n.slice(i + en.length); } }
  if (UI !== 'fr') return n;
  for (const [re, t] of SEAL_TYPES_FR) n = n.replace(re, t);
  // « Flammes Fantasmagoriques Display (18 Boosters) » → « Display Flammes Fantasmagoriques (18 Boosters) »
  if (loc && n.startsWith(loc + ' ')) { const m = n.slice(loc.length + 1).match(/^(.*?)(\s*\(.*\))?$/); if (m && SEAL_DEVANT.test(m[1])) n = m[1] + ' ' + loc + (m[2] || ''); }
  return n;
}
// Logos absents chez TCGdex : même logo chez pokemontcg.io (vérifié le 24/11/2026)
const SEAL_LOGO_ALT = { ecard1: 'ecard1', xy10: 'xy10', 'sm3.5': 'sm35', 'sm7.5': 'sm75', sv01: 'sv1', sv05: 'sv5' };
const sealLogo = x => { const st = sealSet(x); return st ? `https://assets.tcgdex.net/en/${encodeURIComponent(st.serie)}/${encodeURIComponent(st.id)}/logo.png` : null; };
// Image du produit : logo de l'extension si on le trouve, sinon le dessin du type (aussi si le logo ne charge pas)
/* Photos des produits scellés (11/12/2026, Jérémie : « mettre des images ») : les vraies photos des boîtes de la salle 3D
   (salle3d/boites/index.json, ~1 900 produits). Sans photo : le logo de l'extension, sinon le dessin du type. On n'invente aucune image. */
let BOITES = null, boitesP = null;
const loadBoites = () => boitesP || (boitesP = fetch(surSite('salle3d/boites/index.json')).then(r => r.ok ? r.json() : null).then(j => { BOITES = j && j.actif && j.p ? j.p : {}; }).catch(() => { BOITES = {}; }).then(() => { if (/^#\/(recherche|scelle\/)/.test(location.hash)) render(true); }));
// Image d'une boîte ('b') : la face avant à gauche, son côté à droite, et on ne montre que la face. Quand la coupure est tombée au milieu
// de la boîte, on montre la photo entière : « côté » presque aussi large que la face (210 produits, dont l'ETB Étincelles Déferlantes),
// ou image de la liste ci-dessous, relue à l'œil le 24/12/2026 (noms des fichiers de salle3d/boites/).
const BOITES_ENTIERES = new Set('91598 97729 97742 97775 97820 98030 98621 98640 100491 107102 107103 107114 107115 107602 107603 107605 107606 107607 107608 113531 117274 117278 121392 123439 123450 125109 125732 125733 125734 125735 125739 126570 129891 129892 131734 131865 133807 133811 149379 149380 153454 155665 158064 166409 169543 170280 175559 177528 179376 181696 181697 181709 181710 185245 185246 186994 189658 190324 191889 193439 194597 197563 199778 199780 199782 199784 199785 199786 200283 205160 205161 206036 206350 209532 209533 210200 210563 215162 215164 215766 216866 218794 218796 218797 218798 218799 218800 218802 218803 218806 221750 221751 222985 222988 222989 226128 226133 226137 228806 228825 228978 229134 230391 230392 231294 231295 231296 231297 232851 232866 232867 232872 232875 233315 233354 233359 234511 236549 237678 240975 240977 245732 245733 245877 245878 246414 246415 248071 248072 248208 260709 262968 264259 266002 270710 270713 270714 270715 270716 277568 283325 283599 286470 286476 286618 287228 451098 451099 453467 453468 477254 477255 477286 484213 488299 496929 497380 497841 502005 502007 516580 526914 527671 527674 528079 528080 528082 539385 551930 557326 557345 557354 558746 563857 564146 564274 564278 575185 575198 575706 583521 583776 593356 593359 600518 606605 616303 623029 625677 625695 629568 629647 630612 634383 635621 650799 653199 653203 654164 654188 654567 655747 664092 665113 668536 668537 672400 673436 678555 680666 684106 684455 684456 688712 690172 693133 701528 701530 704189 704193 704194 718643 735066 735069 735070 735465 735467'.split(' '));
const boiteFace = v => v[3] === 'b' && (v[0] === '232863' || (v[2] < v[1] * 0.6 && !BOITES_ENTIERES.has(v[0]))); // 232863 : rien à droite, seulement du blanc
const boiteRatio = v => (v[3] === 'b' && !boiteFace(v) ? v[1] + v[2] : +v[1]) || 1;
function sealPhoto(x) {
  if (!BOITES) { loadBoites(); return ''; }
  const v = BOITES[x.id]; if (!Array.isArray(v) || !/^\d+[dt]?$/.test(String(v[0])) || v[0] === '513511') return ''; // 513511 : image « pas de photo » de TCGplayer
  const src = surSite('salle3d/boites/' + v[0] + '.webp');
  return boiteFace(v) ? `<span class="seal-photo seal-face" style="--ra:${(+v[1] || 1).toFixed(3)};background-image:url('${src}')"></span>` : `<img class="seal-photo" src="${src}" alt="" loading="lazy">`;
}
const sealPic = (x, size) => { const ph = sealPhoto(x); if (ph) return ph; const u = sealLogo(x); return `<span class="seal-ic">${SEAL_ICON(x.catFr, size)}</span>${u ? `<img class="seal-logo" src="${u}"${SEAL_LOGO_ALT[x.set.id] ? ` data-alt="https://images.pokemontcg.io/${SEAL_LOGO_ALT[x.set.id]}/logo.png"` : ''} alt="" loading="lazy">` : ''}`; };
function sealedRow(x, extra) {
  const p = sPrice(x);
  return `<a class="line" href="#/scelle/${x.id}"><span class="thumb seal">${sealPic(x, 26)}</span><span class="mid"><b>${esc(sealNom(x))}</b><span>${esc(x.catFr)}${x.asia ? ' · Asie' : ''}${x.added && x.added > '2008' ? ' · ' + x.added.slice(0, 4) : ''}${extra ? ' · ' + extra : ''}</span></span><span class="px"><b class="num">${p ? eur(p) : '—'}</b><span>${x.low ? 'dès ' + eur(x.low) : p ? 'cote' : 'pas de cote'}</span></span></a>`;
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
function sealTokOk(x, t) { if (x.hay.includes(t)) return true; if (x.hayLoc === undefined) x.hayLoc = DB ? norm(sealNom(x)) : undefined; if (x.hayLoc && x.hayLoc.includes(t)) return true; const en = PKM && CARDS ? sealSpecies().get(t) : ''; return !!en && x.hay.includes(en); }
// Tri « par collection » : un bloc par extension, des plus récentes aux plus anciennes (date de sortie de l'extension,
// pas la date d'ajout au catalogue). Les produits asiatiques sont à part : leurs noms ne disent pas l'extension anglaise.
const SEAL_CAT_ORDER = ['Displays', 'ETB', 'Boosters', 'Coffrets', 'Tins', 'Blisters', 'Decks', 'Kits dresseur', 'Sets complets', 'Lots'];
const SEAL_MORE = new Map(); let SEAL_OPEN = null; // années et collections dépliées (« y:2026 », « c:sv10 »)
function sealedResults(params) {
  if (!SEALED) { loadSealed(); return `<div class="pad"><div class="note">Chargement des produits scellés…</div></div>`; }
  const tokens = norm(params.get('q') || '').split(/\s+/).filter(Boolean), cat = params.get('cat'), asiaZone = params.get('zone') === 'asie';
  const ex = excluded(), asiaHidden = [...ASIA].every(l => ex.has(l)), euroHidden = LANGS.map(l => l[0]).filter(l => !ASIA.has(l)).every(l => ex.has(l));
  let res = SEALED.items.filter(x => !!x.asia === asiaZone && (!cat || x.catFr === cat) && tokens.every(t => sealTokOk(x, t)));
  const nEu = SEALED.items.filter(x => !x.asia).length, nAs = SEALED.items.length - nEu;
  const hid = res.filter(x => x.asia ? asiaHidden : euroHidden);
  if (!showHidden) res = res.filter(x => !(x.asia ? asiaHidden : euroHidden));
  const sd = x => { const st = sealSet(x); return (st && st.date) || ''; };
  const ci = x => { const k = SEAL_CAT_ORDER.indexOf(x.catFr); return k < 0 ? 99 : k; };
  const byColl = (S.sort === 'pert' || S.sort === 'recent') && !asiaZone;
  const sorts = { pert: (a, b) => (b.added || '').localeCompare(a.added || ''), 'prix-': (a, b) => (sPrice(b) || 0) - (sPrice(a) || 0), 'prix+': (a, b) => (sPrice(a) || 1e9) - (sPrice(b) || 1e9), recent: (a, b) => (b.added || '').localeCompare(a.added || ''), ancien: (a, b) => (sd(a) || a.added || '9').localeCompare(sd(b) || b.added || '9') };
  res.sort(sorts[S.sort] || sorts.pert);
  const cats = [...new Set(Object.values(CAT_FR))].filter(k => SEALED.items.some(x => !!x.asia === asiaZone && x.catFr === k));
  const qs = (k, v) => { const q = new URLSearchParams(params); v ? q.set(k, v) : q.delete(k); if (k === 'zone') q.delete('cat'); return '#/recherche?' + q; };
  let list;
  if (byColl) {
    // Années → collections → types, chaque niveau se replie. Par défaut : l'année la plus récente ouverte,
    // ses collections repliées. Pendant une recherche ou un filtre de type, tout est déplié.
    const G = new Map(); for (const x of res) { const st = sealSet(x), k = st ? st.id : ''; if (!G.has(k)) G.set(k, { st, items: [] }); G.get(k).items.push(x); }
    const groups = [...G.values()].sort((a, b) => !a.st ? 1 : !b.st ? -1 : (b.st.date || '').localeCompare(a.st.date || ''));
    for (const g of groups) g.items.sort((a, b) => ci(a) - ci(b) || (sPrice(b) || 0) - (sPrice(a) || 0));
    // Produits sans extension reconnue (coffrets à thème, tins, decks…) : rangés par type, à la fin
    const other = groups.find(g => !g.st); if (other) { groups.splice(groups.indexOf(other), 1); const T = new Map(); for (const x of other.items) { if (!T.has(x.catFr)) T.set(x.catFr, { st: null, type: x.catFr, items: [] }); T.get(x.catFr).items.push(x); } groups.push(...[...T.values()].sort((a, b) => ci(a.items[0]) - ci(b.items[0]))); }
    const Y = new Map(); for (const g of groups) { const y = g.st ? year(g.st) || '—' : F('Hors collection'); if (!Y.has(y)) Y.set(y, []); Y.get(y).push(g); }
    const all = tokens.length > 0 || !!cat, years = [...Y.keys()];
    if (!SEAL_OPEN) SEAL_OPEN = new Set(['y:' + years[0]]);
    const open = k => all || SEAL_OPEN.has(k);
    const range = it => { const ps = it.map(sPrice).filter(Boolean); return ps.length ? (ps.length > 1 ? eur(Math.min(...ps)) + ' – ' + eur(Math.max(...ps)) : eur(ps[0])) : ''; };
    const chev = o => `<svg class="seal-chev${o ? ' on' : ''}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    const coll = g => { const k = 'c:' + (g.st ? g.st.id : 't:' + g.type), o = open(k), types = SEAL_CAT_ORDER.filter(t => g.items.some(x => x.catFr === t)).concat([...new Set(g.items.map(x => x.catFr))].filter(t => !SEAL_CAT_ORDER.includes(t)));
      const cb = window.CallItCourbes ? window.CallItCourbes.scelle(g.st, g.items) : null, nb = F(g.items.length > 1 ? '{0} produits' : '{0} produit', g.items.length); // courbe de la display (courbes-sets.js)
      return `<button class="seal-coll" data-act="sopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}${g.st && sealLogo(g.items[0]) ? `<span class="seal-sect-logo"><img class="seal-logo" src="${sealLogo(g.items[0])}" alt="" loading="lazy"></span>` : ''}<span class="mid"><b>${g.st ? esc(setName(g.st)) : esc(g.type)}</b>${cb ? `<span>${cb.ligne}</span><span>${nb}</span></span>${cb.courbe}` : `<span>${nb} · ${range(g.items)}</span></span>`}</button>
      ${o ? (g.st ? types.map(t => { const its = g.items.filter(x => x.catFr === t); return `<div class="seal-type">${esc(t)} · ${its.length}</div><div class="list">${its.map(x => sealedRow(x)).join('')}</div>`; }).join('') : `<div class="list" style="margin-top:8px">${g.items.slice().sort((a, b) => (b.added || '').localeCompare(a.added || '')).slice(0, SEAL_MORE.get(k) || 30).map(x => sealedRow(x)).join('')}</div>${g.items.length > (SEAL_MORE.get(k) || 30) ? `<button class="btn small" data-act="smore2" data-k="${esc(k)}" style="margin:10px auto 0;display:block">${F('Voir plus ({0} restants)', g.items.length - (SEAL_MORE.get(k) || 30))}</button>` : ''}`) : ''}`; };
    // « Tout déplier / Tout replier » retirés (11/12/2026) : chaque année et chaque collection se déplie d'un toucher
    list = years.map(y => { const gs = Y.get(y), k = 'y:' + y, o = open(k), n = gs.reduce((t, g) => t + g.items.length, 0);
        return `<button class="seal-year" data-act="sopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}<b>${esc(y)}</b><span class="sub">${gs[0].st ? F(gs.length > 1 ? (n > 1 ? '{0} collections · {1} produits' : '{0} collections · {1} produit') : n > 1 ? '{0} collection · {1} produits' : '{0} collection · {1} produit', gs.length, n) : F(gs.length > 1 ? '{0} types · {1} produits' : '{0} type · {1} produits', gs.length, n)}</span></button>${o ? `<div class="seal-colls">${gs.map(coll).join('')}</div>` : ''}`; }).join('');
  } else {
    list = `<div class="list">${res.slice(0, sealedShown).map(x => sealedRow(x)).join('')}</div>
  ${res.length > sealedShown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="smore">Voir plus (${(res.length - sealedShown).toLocaleString(LOCALE)} restants)</button></div>` : ''}`;
  }
  // Mosaïque des ETB (11/12/2026, idée de Jérémie) : quand on arrive sur les Scellés, toutes les ETB qui ont une vraie photo,
  // de la plus récente à la plus ancienne, sur deux rangées qui défilent. Toucher une boîte ouvre sa fiche.
  let mosa = '';
  if (!BOITES) loadBoites();
  if (!tokens.length && !cat && !asiaZone && BOITES) {
    // Une seule ETB par extension (la version Pokémon Center ou le carton de 10 ont la même boîte)
    const vu = new Set(), etb = SEALED.items.filter(x => !x.asia && x.catFr === 'ETB' && sealPhoto(x)).sort((a, b) => /Pok[eé]mon Center|Case|\b10\b/i.test(a.name) - /Pok[eé]mon Center|Case|\b10\b/i.test(b.name) || (sd(b) || b.added || '').localeCompare(sd(a) || a.added || ''))
      .filter(x => { const st = sealSet(x), k = st ? st.id : x.id; if (vu.has(k)) return false; vu.add(k); return true; }).sort((a, b) => (sd(b) || b.added || '').localeCompare(sd(a) || a.added || ''));
    if (etb.length > 5) mosa = `<div class="seal-mosa" role="list">${etb.map(x => `<a role="listitem" href="#/scelle/${x.id}" title="${esc(sealNom(x))}">${sealPhoto(x)}</a>`).join('')}</div><div class="pad" style="margin-top:6px"><a class="linkbtn small" href="${qs('cat', 'ETB')}">${esc(F('Voir les {0} ETB', SEALED.items.filter(x => !x.asia && x.catFr === 'ETB').length))}</a></div>`;
  }
  // Allégé le 11/12/2026 : zone et types sur une seule ligne, sans les nombres ; note Cardmarket en petit, en bas
  const empty = !res.length && !hid.length;
  return `<div class="pad chips scroll srch-filt" style="padding-top:10px"><span class="face seal-zone" role="group" aria-label="${esc(tr('Zone'))}"><a class="${!asiaZone ? 'on' : ''}" href="${qs('zone', '')}" aria-pressed="${!asiaZone}">${F('Europe, US')}</a><a class="${asiaZone ? 'on' : ''}" href="${qs('zone', 'asie')}" aria-pressed="${asiaZone}">${F('Asie')}</a></span><a class="chip ${!cat ? 'on' : ''}" href="${qs('cat', '')}">Tout</a>${cats.map(k => `<a class="chip ${cat === k ? 'on' : ''}" href="${qs('cat', k)}">${k}</a>`).join('')}</div>
  ${mosa}  <div class="sect between" style="padding-top:14px"><b style="font-size:var(--t-l)">${res.length.toLocaleString(LOCALE)} produit${res.length > 1 ? 's' : ''}</b><label class="sub">tri : <select data-act="sort" style="border:0;background:transparent;font-weight:600">${[['pert', asiaZone ? 'plus récents' : 'par collection'], ['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['ancien', 'plus anciens']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  ${empty ? `<div class="pad stack" style="margin-top:14px">${oupsBloc('', `<span class="sub">${esc(params.get('q') ? F('Aucun produit pour « {0} ». Essaie un nom de set ou un type (Display, ETB, coffret).', params.get('q')) : F('Aucun produit de ce type ici.'))}</span>`)}</div>` : list}
  ${hid.length ? `<div class="pad srch-hid"><span>${showHidden ? 'Produits de langues exclues affichés.' : `${hid.length} produit${hid.length > 1 ? 's' : ''} masqué${hid.length > 1 ? 's' : ''} (langues exclues).`}</span><button class="linkbtn small" data-act="showhidden">${showHidden ? 'Masquer' : 'Voir'}</button></div>` : ''}
  ${empty ? '' : `<div class="pad small muted" style="margin-top:14px">${asiaZone ? 'Cotes Cardmarket du ' + fdate(SEALED.generated) + '.' : 'Cotes Cardmarket du ' + fdate(SEALED.generated) + ', toutes langues européennes confondues.'}</div>`}`;
}
const CM_LANG = { en: 1, fr: 2, de: 3, es: 4, it: 5, 'zh-cn': 6, ja: 7, pt: 8, ko: 10, 'zh-tw': 11 };
const EBAY_WORD = { fr: 'français', de: 'deutsch', it: 'italiano', es: 'español', pt: 'português', en: 'english', ja: 'japanese', ko: 'korean', 'zh-tw': 'chinese', 'zh-cn': 'chinese', th: 'thai', id: 'indonesian' };
let sealedLang = null;
// Recherche eBay d'un produit scellé (06/12/2026, Jérémie : « mettre les scellés dans les envies pour avoir les enchères ») :
// son nom (anglais, comme Cardmarket), cherché dans les jeux de cartes à collectionner, boîtes vides écartées par le serveur
const sealQ = x => x.name.replace(/\s+/g, ' ').trim().slice(0, 100);
function viewSealed(id) {
  // Les photos des boîtes aussi : ouverte par un lien, la fiche montrait le logo du set au lieu de la photo du produit (24/12/2026)
  if (!SEALED || !BOITES) { loadSealed(); loadBoites(); return `<div class="top">${backBtn()}</div><div class="pad"><div class="note">Chargement…</div></div>${tabs('')}`; }
  const x = SEALED.byId.get(+id);
  if (!x) return `<div class="top">${backBtn()}</div>${impasse('Ce produit n’existe plus dans le catalogue.', [['#/recherche?t=scelles', 'Voir les scellés']])}${tabs('')}`;
  const langs = sealedLangs(x), mine = sealedCol.filter(it => it.pid === x.id);
  const vis = langs.filter(l => !excluded().has(l));
  const lang = sealedLang && langs.includes(sealedLang) ? sealedLang : (langs.includes(S.nameLang) ? S.nameLang : vis[0] || langs[0]);
  const p = sPrice(x);
  const cmUrl = `https://www.cardmarket.com/fr/Pokemon/Products?idProduct=${x.id}${CM_LANG[lang] ? '&language=' + CM_LANG[lang] : ''}`;
  const ebay = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(x.name + ' ' + (EBAY_WORD[lang] || ''))}`);
  return `<div class="top">${backBtn()}<h1 class="title">${esc(sealNom(x))}</h1></div>
  <div class="pad"><div class="seal-hero${sealPhoto(x) ? ' ph' : ''}"><div class="seal-pic">${sealPic(x, 56)}</div><span class="seal-cat">${SEAL_ICON(x.catFr, 16)} ${esc(x.catFr)}</span></div>
  <div class="sub" style="margin-top:10px">${esc(x.catFr)}${x.asia ? ' · ' + tr('produit asiatique') : ' · ' + tr('édition européenne')}${x.added && x.added > '2008' ? ' · ' + F('au catalogue depuis {0}', x.added.slice(0, 4)) : ''}</div>
  ${p ? `<p class="summary">${x.low ? F('Vaut environ {0} ; l’offre la moins chère sur Cardmarket est à {1}.', `<b>${eur(p)}</b>`, `<b>${eur(x.low)}</b>`) : F('Vaut environ {0}.', `<b>${eur(p)}</b>`)}</p>` : '<p class="summary">Pas encore de cote pour ce produit.</p>'}</div>
  <div class="sect"><div class="small" style="font-weight:600">Langue</div></div>
  <div class="pad chips scroll">${langs.map(l => `<button class="chip ${l === lang ? 'on' : ''}" data-act="slang" data-v="${l}">${LANG[l].name}</button>`).join('')}</div>
  <div class="pad btns" style="margin-top:14px"><button class="btn primary" data-act="sadd" data-id="${x.id}" data-lang="${lang}">${tr('Ajouter à ma collection')}</button><button class="btn wishbtn${wished('sealed:' + x.id) ? ' on' : ''}" data-act="heart" data-key="sealed:${x.id}">${icon('heart', 18)} ${wished('sealed:' + x.id) ? 'Dans mes envies' : 'Envie'}</button></div>
  <div class="sect between"><h2 class="h2">Prix</h2><span class="sub">Cardmarket</span></div>
  <div class="pad stack"><div class="prices"><div><div class="lab">Cote</div><div class="val num">${eur(x.trend)}</div></div><div><div class="lab">Moins chère</div><div class="val num">${eur(x.low)}</div></div><div><div class="lab">Langue</div><div class="val" style="font-size:var(--t-m)">${esc(LANG[lang].short)}</div></div></div>
  <div class="note">${x.asia ? 'Prix de ce produit asiatique sur Cardmarket.' : 'Cardmarket donne un seul prix pour toutes les langues européennes. Un produit scellé français ou allemand peut valoir plus ou moins que l’anglais.'} ${esc(F('Pour le prix réel en {0}, ouvre les offres filtrées ci-dessous.', langNames([lang])[0]))}</div></div>
  <div class="sect between"><h2 class="h2">Historique des prix</h2><span class="sub">relevé chaque matin</span></div>
  <div class="pad"><div class="panel stack" style="gap:6px" id="hist" data-cm="${x.id}" data-key=""><div class="small">Chargement de l’historique…</div></div></div>
  <div class="pad stack" style="margin-top:16px"><div class="panel fc-ebay" id="fc-ebay" data-q="${esc(sealQ(x))}" data-key="sealed:${x.id}" data-v="0" data-s="1" hidden></div></div>
  <div class="pad stack" style="margin-top:16px">
    <a class="btn full between" href="${esc(ebay.url)}" target="_blank" rel="noopener sponsored"><span>Chercher sur eBay</span><span class="small">${esc(linkTag(ebay))}</span></a>
    <a class="btn full between" href="${cmUrl}" target="_blank" rel="noopener"><span>${esc(F('Offres Cardmarket en {0}', langNames([lang])[0]))}</span><span class="small">lien externe, sans commission</span></a>
  </div>
  ${mine.length ? `<div class="sect"><h2 class="h2">Dans ma collection</h2></div><div class="list">${mine.map(it => `<div class="line"><span class="mid"><b>${esc(LANG[it.lang] ? LANG[it.lang].name : it.lang)} · ${it.qty || 1} ×</b><span>payé ${it.paid != null ? money(it.paid, it.cur) : '—'}${it.date ? ' · ' + esc(it.date) : ''}</span></span><button class="btn small" data-act="sdel" data-id="${it.id}">Retirer</button></div>`).join('')}</div>` : ''}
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
function sealedValue() { if (!SEALED) return 0; return mesScelles().reduce((s, it) => { const x = SEALED.byId.get(it.pid); return s + (x ? toUser(sPrice(x)) || 0 : 0) * (it.qty || 1); }, 0); }
function mySealedBlock() {
  if (!mesScelles().length) return '';
  if (!SEALED) { loadSealed(); return ''; }
  const rows = sealedCol.map(it => [it, SEALED.byId.get(it.pid)]).filter(r => r[1]);
  return `<div class="sect between"><h2 class="h2">Mes scellés</h2><span class="sub">${money(sealedValue())}</span></div><div class="list">${rows.map(([it, x]) => sealedRow(x, (LANG[it.lang] ? LANG[it.lang].short : it.lang) + ' · ' + (it.qty || 1) + ' ×')).join('')}</div>`;
}

/* ---------- Comptes (Supabase) : connexion par lien e-mail, collection synchronisée ---------- */
// Adresse et clé publique du projet Supabase (faites pour être dans l'appli ; la sécurité vient des règles RLS)
const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
let sb = null, me = null, syncT = null, syncing = false, lastSync = load('lastSync', null);
let deletedIds = load('deletedIds', []);
const acctReady = () => !!(SUPA.url && SUPA.key);
async function supa() {
  if (sb || !acctReady()) return sb;
  if (!window.supabase) await loadScript('vendor/supabase/supabase.js');
  sb = window.supabase.createClient(SUPA.url, SUPA.key, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, autoRefreshToken: true } });
  sb.auth.onAuthStateChange((ev, session) => {
    const was = me; me = session ? session.user : null;
    if (me && !was) { syncNow(true); checkStatsAdmin(); savePushToken(); const ret = load('retourConnexion', ''); if (ret) { save('retourConnexion', ''); if (location.hash !== ret) location.hash = ret; } }
    if (!me) { statsAdmin = false; STATS = null; }
    if (ev === 'SIGNED_OUT') me = null;
    render();
  });
  const { data } = await sb.auth.getSession(); me = data.session ? data.session.user : null;
  if (me) { checkStatsAdmin(); setTimeout(avisAlerte, 4000); }
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  return sb;
}
/* Notifications sur le téléphone : l'appli Android/iPhone (mobile/natif/natif.js) donne un jeton Firebase ;
   on le range dans le compte (table appareils) pour que le serveur puisse prévenir ce téléphone. */
async function savePushToken() {
  let jeton = null; try { jeton = localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  if (!jeton || !me || !sb) return;
  const plateforme = (window.CallItNatif && window.CallItNatif.plateforme) === 'ios' ? 'ios' : 'android';
  try { await sb.from('appareils').upsert({ user_id: me.id, jeton, plateforme, langue: UI, types: pushTypesOn(), maj: new Date().toISOString() }); } catch (e) { /* réessayé à la prochaine connexion */ }
}
/* Types de notifications : chacun choisit les siens. Une notification coupée depuis 30 jours est
   proposée de nouveau, une seule fois par mois, en bas des Réglages et sur l'accueil. */
const PUSH_TYPES = [
  ['cartes', 'Cartes recherchées', 'Quand on trouve une carte de tes envies.'],
  ['avis', 'Avis sur mes analyses', 'Quand des visiteurs donnent leur avis sur ta carte.'],
  ['sorties', 'Sorties Pokémon', 'Quand une nouvelle extension ou un coffret est annoncé.'],
  ['nouveautes', 'Nouveautés CallIt!', 'Rarement : une nouvelle fonction utile.']
];
const pushPrefs = () => load('pushTypes', {}); // { avis: { off: 1764423000000 } } : seules les notifications coupées y sont
const pushTypesOn = () => { const p = pushPrefs(); return PUSH_TYPES.map(t => t[0]).filter(k => !p[k]); };
function pushSetType(k, on) {
  const p = pushPrefs(); if (on) delete p[k]; else p[k] = { off: Date.now() };
  save('pushTypes', p); savePushToken();
}
const MOIS = 30 * 864e5;
function pushSuggest() { // une notification coupée depuis 30 jours, si on n'en a rien proposé ce mois-ci
  let on = false; try { on = !!localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  if (!pushOk() || !on || Date.now() - load('pushSuggestAt', 0) < MOIS) return null;
  const p = pushPrefs(); return PUSH_TYPES.find(t => p[t[0]] && Date.now() - p[t[0]].off > MOIS) || null;
}
function pushSuggestBanner() {
  const t = pushSuggest(); if (!t) return '';
  return `<div class="pad" style="margin-top:12px"><div class="banner short"><div style="flex:1"><b>${tr('Remettre « {0} » ?').replace('{0}', tr(t[1]))}</b><div class="small">${tr(t[2])}</div></div><button class="btn small primary" data-act="pushtype1" data-k="${t[0]}">${tr('Remettre')}</button><button class="iconbtn" data-act="pushsuggestno" aria-label="${tr('Fermer')}">✕</button></div></div>`;
}
window.addEventListener('callit:push', () => { savePushToken(); });
// Réglages : n'apparaît que dans l'appli du téléphone, une fois Firebase branché (PUSH_PRET dans natif.js)
const pushOk = () => !!(window.CallItNatif && window.CallItNatif.notifications && window.CallItNatif.notifications.pret);
function pushRow() {
  if (!pushOk()) return '';
  let on = false; try { on = !!localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  const head = `<div class="setrow"${on ? '' : ' style="border-bottom:0"'}><span><b style="font-size:var(--t-m)">${tr('Alertes sur ce téléphone')}</b><div class="small">${tr(on ? (me ? 'Choisis celles que tu veux recevoir.' : 'Activées. Connecte-toi pour les recevoir.') : 'Une notification quand on trouve une carte que tu cherches.')}</div></span>${on ? '' : `<button class="btn small" data-act="pushon">${tr('Activer')}</button>`}</div>`;
  const p = pushPrefs();
  const rows = on ? PUSH_TYPES.map(([k, l, d], i) => `<label class="setrow"${i === PUSH_TYPES.length - 1 ? ' style="border-bottom:0"' : ''}><span><span style="font-size:var(--t-m);font-weight:600">${tr(l)}</span><div class="small">${tr(d)}</div></span><input type="checkbox" class="sw" data-act="pushtype" data-k="${k}"${p[k] ? '' : ' checked'}></label>`).join('') : '';
  return `<div class="pad" style="margin-top:10px"><div class="panel">${head}${rows}</div></div>`;
}
const hadSession = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token/.test(k)); } catch (e) { return false; } };
function syncSoon() { if (!me) return; clearTimeout(syncT); syncT = setTimeout(() => syncNow(false), 1500); }
async function syncNow(full) {
  if (!me || syncing) return; syncing = true;
  try {
    const rows = [...collection.map(it => ({ id: it.id, kind: 'card', data: it, deleted: false })), ...sealedCol.map(it => ({ id: it.id, kind: 'sealed', data: it, deleted: false })), ...wish.items.map(it => ({ id: it.id, kind: 'wish', data: it, deleted: false })), ...wish.folders.map(f => ({ id: f.id, kind: 'folder', data: f, deleted: false })), ...myDecks.map(d => ({ id: d.id, kind: 'deck', data: d, deleted: false })), ...deletedIds.map(d => ({ id: d.id, kind: d.kind, data: {}, deleted: true }))]
      .map(r => Object.assign(r, { user_id: me.id, updated_at: new Date().toISOString() }));
    if (full) {
      // À la connexion : on récupère le compte et on fusionne (rien n'est perdu d'un côté ni de l'autre)
      const { data, error } = await sb.from('collection_items').select('id,kind,data,deleted'); if (error) throw error;
      const gone = new Set(data.filter(r => r.deleted).map(r => r.id)), haveC = new Set(collection.map(x => x.id)), haveS = new Set(sealedCol.map(x => x.id));
      let added = 0;
      for (const r0 of data) { if (r0.deleted) continue; const r = Object.assign({}, r0, { data: cleanRow(r0.data, r0.kind) }); if (!r.data) continue; if (r.kind === 'card' && !haveC.has(r.id) && knownKey(r.data.key)) { collection.push(r.data); added++; } if (r.kind === 'sealed' && !haveS.has(r.id)) { sealedCol.push(r.data); added++; } if (r.kind === 'folder' && !wish.folders.some(f => f.id === r.id)) wish.folders.push(r.data); if (r.kind === 'deck' && !myDecks.some(d => d.id === r.id)) { myDecks.push(r.data); added++; } if (r.kind === 'wish' && !wish.items.some(x => x.id === r.id && x.key)) { if (!wish.items.some(x => x.key === r.data.key)) { wish.items.push(r.data); added++; } } }
      wish.items = wish.items.filter(x => !gone.has(x.id)); wish.folders = wish.folders.filter(f => f.id === 'f0' || !gone.has(f.id)); save('wish', wish);
      collection = collection.filter(x => !gone.has(x.id)); sealedCol = sealedCol.filter(x => !gone.has(x.id));
      myDecks = myDecks.filter(x => !gone.has(x.id)); save('decks', myDecks); save('collection', collection); save('sealed', sealedCol);
      if (added) toast(pl(added, 'élément récupéré', 'éléments récupérés') + ' depuis ton compte');
    }
    if (rows.length) { const { error } = await sb.from('collection_items').upsert(rows); if (error) throw error; }
    deletedIds = []; save('deletedIds', []); lastSync = new Date().toISOString(); save('lastSync', lastSync);
  } catch (e) { toast('Synchronisation impossible pour le moment'); }
  syncing = false; render();
}
const markDeleted = (id, kind) => { deletedIds.push({ id, kind }); save('deletedIds', deletedIds); };
// « Me connecter » (30/11/2026) : le lien ne crée pas de compte. Une adresse inconnue (faute de frappe) le dit au lieu de créer un 2e compte vide.
async function sendMagicLink(email, connecter) {
  const c = await supa(); if (!c) return;
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: !connecter, emailRedirectTo: window.CallItNatif ? 'callit://auth' : location.origin + location.pathname, data: { lang: UI } } });
  if (error && connecter && (error.code === 'otp_disabled' || /signups not allowed/i.test(error.message || ''))) { acctSent = ''; acctInconnu = email; render(); return; }
  toast(error ? 'Envoi impossible : vérifie l’adresse' : 'Lien envoyé ! Ouvre ton e-mail sur cet appareil');
  if (!error) { acctSent = email; acctInconnu = ''; if (/^#\/stats/.test(location.hash)) save('retourConnexion', '#/stats'); render(); }
}
let acctTesteur = ''; // « ios » ou « android » si la case du test était cochée à l'envoi (pour le dire dans la confirmation)
let acctOuvert = false; // Réglages : bloc du compte déplié (06/12/2026)
let acctSent = '', acctInconnu = '', acctMode = 'creer', acctVoir = false, lienCompteVu = false; // lienCompteVu : ancien lien partagé vers #/reglages, compte montré une fois
// Boutons « Créer mon compte » / « Me connecter » partout dans l'appli (data-cm) : Réglages s'ouvre sur le bloc du compte, avec ce choix en vert
// (data-cm sert aussi d'identifiant Cardmarket sur #hist : seules les valeurs creer / connecter comptent ici)
document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-cm="creer"],[data-cm="connecter"]'); if (el) { acctMode = el.dataset.cm; acctVoir = true; acctInconnu = ''; } }, true);
// Case « M'inscrire aussi au test de l'appli » sous l'adresse du compte (01/12/2026, Jérémie) : pas dans l'appli téléphone
// (déjà installée), ni si cette adresse est déjà inscrite pour ce téléphone
function testerCase() {
  if (window.CallItNatif || testerDoneFor(testerOsAppareil())) return '';
  const ios = testerOsAppareil() === 'ios';
  return `<label class="tst-case"><input type="checkbox" name="testeur"><span>${ios ? 'M’inscrire aussi sur la liste d’attente de l’appli iPhone' : 'M’inscrire aussi au test de l’appli Android'}${ios ? '' : ' <span class="small">(adresse Gmail)</span>'}</span></label>`;
}
function accountPanel() {
  if (!acctReady()) return `<div class="pad"><div class="note">Les comptes gratuits arrivent très bientôt : ta collection sera sauvegardée et retrouvée sur tous tes appareils.</div></div>`;
  if (me) return `<div class="pad"><div class="panel stack" style="gap:10px"><div class="between"><b style="font-size:var(--t-m)">Mon compte</b><span class="lg" style="font-size:var(--t-s);padding:2px 8px">gratuit</span></div>
    <div class="sub">Connecté : <b>${esc(me.email || '')}</b></div>
    <div class="small">${syncing ? 'Synchronisation…' : lastSync ? 'Collection sauvegardée · ' + new Date(lastSync).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : 'Pas encore synchronisée'}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-act="syncnow">Synchroniser</button><button class="btn small" data-act="logout">Se déconnecter</button></div>
    <div class="small"><a href="#/confidentialite">Données personnelles</a> · <a href="#" data-act="delacct">Supprimer mon compte</a></div>
    ${statsAdmin ? `<a class="btn small" href="#/stats" style="align-self:flex-start">${icon('chart', 14)} Statistiques de CallIt!</a>` : ''}</div></div>`;
  // Deux choix visibles (30/11/2026, demandé par Jérémie) : « Créer mon compte » et « Me connecter », sous la même adresse.
  // Le bouton vert est celui qu'on est venu chercher (« Me connecter » touché ailleurs dans l'appli = vert ici).
  const cx = acctMode === 'connecter';
  const bC = `<button class="btn${cx ? '' : ' primary'}" style="height:44px" value="creer">Créer mon compte</button>`, bX = `<button class="btn${cx ? ' primary' : ''}" style="height:44px" value="connecter">Me connecter</button>`;
  // Réglages (06/12/2026) : replié en une ligne tant qu'on ne l'a pas demandé, pour voir tout de suite les réglages
  const plie = location.hash.startsWith('#/reglages') && !acctOuvert && !acctVoir && !acctSent && !acctInconnu;
  if (plie) return `<div class="pad" id="compte"><button class="panel rg-compte" data-act="acctouvrir" aria-expanded="false"><span class="rg-ic" style="--c:#0a7a44" aria-hidden="true">${icon('user', 18)}</span><span class="rg-t"><b>Crée ton compte gratuit</b><span class="small">Ta collection partout, l’Analyse complète, le Social</span></span><span class="btn small primary" aria-hidden="true">Créer</span></button></div>`;
  return `<div class="pad" id="compte"><div class="panel stack" style="gap:10px"><b style="font-size:var(--t-m)">Ton compte gratuit</b>
    ${compteAtouts()}<div class="small">Gratuit, sans mot de passe : un lien par e‑mail suffit.</div>
    ${acctSent ? `<div class="note">Lien envoyé à <b>${esc(acctSent)}</b>. Ouvre l’e-mail et touche le lien : tu reviens ici avec ton compte ouvert. Pense à regarder dans les indésirables.${acctTesteur === 'ios' ? ' <span>Tu es aussi sur la liste d’attente de l’appli iPhone.</span>' : acctTesteur ? ' <span>Ton inscription au test de l’appli Android est faite aussi : on t’envoie le lien par e-mail sous 48 h.</span>' : ''}</div>` : ''}
    ${acctInconnu ? `<div class="note">Aucun compte avec <b>${esc(acctInconnu)}</b>. Vérifie l’adresse, ou touche « Créer mon compte ».</div>` : ''}
    <form class="stack" style="gap:8px" data-act="magic"><input class="fld" style="height:44px;max-width:440px" type="email" name="email" required autocomplete="email" placeholder="ton@email.fr" value="${esc(acctInconnu || acctSent || '')}">${testerCase()}<div class="row" style="gap:8px;flex-wrap:wrap">${cx ? bX + bC : bC + bX}</div></form>
    <div class="small"><a href="#/confidentialite">Données personnelles</a></div></div></div>`;

}
// Ce que le compte gratuit débloque (05/12/2026, Jérémie : « un truc aguicheur sur tout ce que ça permet de faire ») :
// dans Réglages › Compte et dans la fenêtre « Rejoins les Graders » du Social. Seulement des choses vraies aujourd'hui.
function compteAtouts() {
  const l = [['#0a7a44', 'coll', 'Ta collection sur tous tes appareils'], ['#3a6ea5', 'search', 'L’Analyse complète : coins, bords, surface'],
    ['#7a3a44', 'social', 'Voter, publier tes cartes, monter en rang'], ['#c58a12', 'share', 'Tes analyses gardées, avec les avis des autres']];
  return `<ul class="atouts">${l.map(([c, i, t]) => `<li><span class="atouts-ic" style="--c:${c}" aria-hidden="true">${icon(i, 16)}</span><span>${tr(t)}</span></li>`).join('')}</ul>`;
}
/* ---------- Statistiques (réservées au propriétaire) ----------
   Le serveur vérifie lui-même que le compte connecté a le droit (fonction stats_globales, voir outils/supabase/schema.sql).
   Seuls des totaux anonymes arrivent ici : jamais d'e-mail ni « qui possède quoi ». */
let statsAdmin = false, STATS = null, STATS_ACT = null, statsLoading = false, statsErr = '';
async function checkStatsAdmin() {
  try { const { data, error } = await sb.rpc('stats_suis_je_admin'); statsAdmin = !error && data === true; } catch (e) { statsAdmin = false; }
  if (statsAdmin && /^#\/(reglages|stats)/.test(location.hash)) render();
}
async function loadStats() {
  if (statsLoading) return; statsLoading = true; statsErr = '';
  try {
    const [g, a] = await Promise.all([sb.rpc('stats_globales'), sb.rpc('stats_activite').then(r => r, e => ({ error: e })) /* l'objet de supabase n'a pas de .catch : seulement .then */]);
    if (g.error) throw g.error; STATS = g.data;
    // Activité des autres comptes (outils/supabase/stats_activite.sql) : absente tant que le SQL n'est pas lancé
    STATS_ACT = a && !a.error ? a.data : null;
  }
  catch (e) { statsErr = e && e.code === '42501' ? 'refus' : 'reseau'; }
  statsLoading = false; render();
}
function viewStats() {
  const head = `<div class="top">${backBtn()}<h1 class="title">Statistiques</h1></div>`;
  const msg = t => head + `<div class="pad" style="margin-top:8px"><div class="note">${t}</div></div>`;
  if (!acctReady()) return msg('Les comptes ne sont pas encore ouverts.');
  if (!sb) { supa().then(render); return msg('Chargement…'); }
  if (!me) return head + `<div class="pad" style="margin-top:8px"><div class="note">Connecte-toi avec ton adresse e-mail pour voir les chiffres. Tu reçois un lien : ouvre-le sur cet appareil, tu reviens ici.</div></div>` + accountPanel();
  if (statsErr === 'refus') return msg('Cette page est réservée.');
  if (statsErr) return msg('Chiffres indisponibles pour le moment. <a href="#" data-act="statsreload">Réessayer</a>');
  if (!STATS) { loadStats(); return msg('Chargement des chiffres…'); }
  const X = STATS, n = v => Number(v || 0).toLocaleString(LOCALE);
  const tile = (v, l, sub) => `<div class="panel statt"><div class="num">${n(v)}</div><div class="sub">${l}</div>${sub ? `<div class="small">${sub}</div>` : ''}</div>`;
  const pctOf = (a, b) => b ? Math.round(100 * a / b) + ' % des comptes' : '';
  const cardLine = (r, i) => {
    const c = BYKEY.get(r.key), g = /^(mtg|ygo|op|lor|fab|rb|gun|dg):/.exec(r.key || ''), lab = c ? cardName(c) : (r.key || '');
    const sub = c ? esc(setName(c.set)) + ' · ' + esc(numLabel(c)) : g ? esc(GAMES[g[1]].name) : '';
    const inner = `<span class="statrank">${i + 1}</span>${c ? `<span class="thumb">${cimg(c)}</span>` : ''}<span class="mid"><b>${esc(lab)}</b><span>${sub}</span></span><span class="px"><b class="num">${n(r.n)}</b><span class="small">${r.n > 1 ? 'personnes' : 'personne'}</span></span>`;
    return c ? `<a class="line" href="#/carte/${encodeURIComponent(r.key)}">${inner}</a>` : `<div class="line">${inner}</div>`;
  };
  const weeks = X.semaines || [];
  const bars = (k, label) => {
    const max = Math.max(1, ...weeks.map(w => w[k] || 0)), tot = weeks.reduce((a, w) => a + (w[k] || 0), 0);
    const last = weeks.length ? weeks[weeks.length - 1][k] || 0 : 0;
    return `<div class="panel stack" style="gap:8px"><div><b>${label}</b><div class="small">${F('{0} en 12 semaines, dont {1} cette semaine', n(tot), n(last))}</div></div>
      <div class="statbars" role="img" aria-label="${esc(label)} par semaine">${weeks.map(w => { const v = w[k] || 0; return `<span class="statbar" title="Semaine du ${esc(fmtDate(w.s))} : ${n(v)}"><i style="height:${v ? Math.max(4, Math.round(100 * v / max)) : 0}%"></i></span>`; }).join('')}</div>
      <div class="between small"><span>${weeks.length ? fdate(weeks[0].s) : ''}</span><span>cette semaine</span></div></div>`;
  };
  const top = X.top_envies || [], topc = X.top_collection || [];
  return head + `<div class="pad stack" style="gap:6px;margin-top:4px"><div class="small">Chiffres globaux et anonymes, mis à jour à l’ouverture de la page (${esc(new Date(X.maj).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }))}). <a href="#" data-act="statsreload">Actualiser</a></div></div>
  ${statsActivite(n, tile)}
  <div class="sect"><h2 class="h2">Comptes</h2></div>
  <div class="pad statgrid">${tile(X.utilisateurs, 'comptes créés')}${tile(X.actifs_30j, 'connectés ces 30 jours', pctOf(X.actifs_30j, X.utilisateurs))}</div>
  <div class="sect"><h2 class="h2">Envies</h2></div>
  <div class="pad statgrid">${tile(X.envies, 'cartes en envie')}${tile(X.avec_envies, 'comptes avec des envies', pctOf(X.avec_envies, X.utilisateurs))}${tile(X.dossiers, 'dossiers d’envies')}</div>
  <div class="sect"><h2 class="h2">Collections et decks</h2></div>
  <div class="pad statgrid">${tile(X.cartes_total, 'cartes en collection', n(X.cartes_lignes) + ' lignes')}${tile(X.avec_collection, 'collections', pctOf(X.avec_collection, X.utilisateurs))}${tile(X.scelles, 'produits scellés')}${tile(X.decks, 'decks', n(X.avec_decks) + ' comptes')}</div>
  <div class="sect"><h2 class="h2">Dans le temps</h2></div>
  <div class="pad stack" style="gap:10px">${bars('inscrits', 'Nouveaux comptes')}${bars('envies', 'Cartes ajoutées aux envies')}${bars('decks', 'Decks créés')}</div>
  <div class="sect"><h2 class="h2">Cartes les plus demandées</h2><div class="small" style="margin-top:4px">Nombre de comptes qui ont la carte dans leurs envies.</div></div>
  ${top.length ? `<div class="list">${top.map(cardLine).join('')}</div>` : '<div class="pad small">Aucune envie pour le moment.</div>'}
  <div class="sect"><h2 class="h2">Cartes les plus collectionnées</h2></div>
  ${topc.length ? `<div class="list">${topc.map(cardLine).join('')}</div>` : '<div class="pad small">Aucune carte pour le moment.</div>'}`;
}
// Ce que font les autres (ton compte et ceux de stats_admins retirés) : analyses, lectures de carte, nouveaux comptes.
// Les étapes du parcours et les partages anonymes sont dans GoatCounter (événements parcours/… et partage/…).
function statsActivite(n, tile) {
  const A = STATS_ACT;
  if (!A) return `<div class="sect"><h2 class="h2">Activité des visiteurs</h2></div><div class="pad small">Pas encore installée : lance outils/supabase/stats_activite.sql dans Supabase.</div>`;
  const depuis = A.depuis ? new Date(A.depuis).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="sect"><h2 class="h2">Activité des visiteurs</h2><div class="small" style="margin-top:4px">Sans ton compte. ${depuis ? 'Analyses comptées depuis le ' + esc(depuis) + '.' : 'Aucune analyse comptée pour l’instant.'}</div></div>
  <div class="pad statgrid">${tile(A.analyses_jour, 'analyses complètes aujourd’hui', n(A.analyseurs_jour) + (A.analyseurs_jour > 1 ? ' comptes' : ' compte'))}${tile(A.analyses_total, 'analyses complètes en tout', n(A.analyseurs_total) + (A.analyseurs_total > 1 ? ' comptes' : ' compte'))}${tile(A.lectures_jour, 'lectures de carte aujourd’hui', n(A.lectures_total) + ' en tout')}${tile(A.comptes_jour, 'nouveaux comptes aujourd’hui', n(A.comptes_total) + ' en tout')}</div>
  <div class="pad small">Étapes du scan et partages (sans compte aussi) : <a href="https://callit.goatcounter.com" target="_blank" rel="noopener">GoatCounter</a>, lignes « parcours/… » et « partage/… ».</div>`;
}
// Lien d'analyse expiré (callitcards.com/zu42g après 48 h) : l'accueil, avec l'invitation à analyser sa carte, au lieu d'une erreur
let LIEN_EXPIRE = /[?&]lien=expire\b/.test(location.search);
if (LIEN_EXPIRE) history.replaceState(null, '', location.pathname + location.hash);
function expiredBanner() {
  if (!LIEN_EXPIRE) return '';
  return `<div class="pad" style="padding-top:max(14px, var(--safe-area-inset-top, env(safe-area-inset-top, 0px)))"><div class="banner"><div style="flex:1"><b>${F('Analyse ta carte gratuitement')}</b><div class="small">${F('Ce lien d’analyse a expiré : il dure 7 jours. Une photo suffit pour mesurer la tienne.')}</div></div><a class="btn small primary" href="#/centrage" data-act="expclose">${F('Analyser')}</a><button class="iconbtn" data-act="expclose" aria-label="${F('Fermer')}" style="width:32px;height:32px">✕</button></div></div>`;
}
// Bandeau : après la 1re carte, puis de nouveau à partir de 5 si on l'a fermé
function acctBanner(short) {
  if (!acctReady() || me) return '';
  const n = collection.length + sealedCol.length, closedAt = load('bannerClosedAt', 0);
  if (n < 5 || (closedAt && closedAt >= 5 && n < 20)) return '';
  // Bandeau compte (11/12/2026) : à gauche le titre et « Déjà un compte ? Me connecter » en petit, titre en haut, puis le bouton vert « Créer un compte » avec « Me connecter » juste à côté ; croix discrète dans le coin
  const x = `<button class="acct-x" data-act="bannerclose" aria-label="Fermer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  const deja = `<a class="acct-lien" href="#/reglages" data-cm="connecter">Me connecter</a>`;
  return `<div class="pad" style="margin-top:12px"><div class="banner acct-b">${x}
<div class="acct-t"><b>Garde ta collection en sécurité</b><span class="small">Ton adresse e-mail et 3 clics, c’est tout.</span></div><div class="acct-pied"><a class="btn small primary" href="#/reglages" data-cm="creer">Créer un compte</a>${deja}</div></div></div>`;
}

/* « Pourquoi c'est gratuit ? » (#/gratuit, 13/12/2026, demande de Jérémie) : d'où vient l'argent, en 4 points, menu ☰ > Aide.
   Pas de prix du Pro tant qu'il n'est pas en vente ; rien sur des « stats anonymes » tant que rien n'existe. */
function viewGratuit() {
  const M = '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>';
  const ic = p => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const rows = [
    ['green', ic('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'), 'Les liens partenaires', 'Quand tu achètes sur eBay ou Amazon par un lien marqué « lien partenaire », le site nous reverse une petite commission. Tu paies exactement le même prix.'],
    ['calme:#0a5a7a', ic('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14 19a4 4 0 0 1 7 0"/>'), 'Tout le monde est montré', 'On affiche tous les sites et toutes les boutiques, qu’ils nous paient ou non, et jamais dans l’ordre de la commission.'],
    ['calme:#6b4fa3', ic('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'), 'Tes données restent à toi', 'On ne vend jamais tes données, ta collection ni tes envies. Pas de publicité ciblée. <a href="#/confidentialite">Données personnelles</a>'],
    ['calme:#b07a0c', ic('<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/>'), 'Les analyses de carte', 'Chaque analyse nous coûte un peu. Des crédits sont offerts chaque mois à tous les comptes ; une formule Pro, facultative, viendra plus tard pour ceux qui en font beaucoup.'],
  ];
  const sw = c => /^calme:/.test(c) ? `<span class="hl-sw sw-calme" style="--c:${c.slice(6)}">` : `<span class="hl-sw sw-${c}">`;
  return `<div class="top">${backBtn()}<h1 class="title">Pourquoi c’est gratuit ?</h1></div>
  <div class="pad gr-wrap">
    <div class="gr-lead"><p class="gr-big">Fait par un collectionneur,<br>pour les collectionneurs.</p>
    <p class="gr-sub">${F('{0} est gratuit et le restera pour l’essentiel : cote, collection, centrage, recherche.', M)}<br>${F('Voici d’où vient l’argent qui le fait tourner.')}</p></div>
    <div class="gr-list">${rows.map(([c, i, t, d]) => `<div class="gr-row">${sw(c)}${i}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>
    <p class="gr-foot">Une question ? <a href="mailto:request@callitcards.com">request@callitcards.com</a></p>
  </div>${tabs('')}`;
}
function viewPrivacy() {
  return `<div class="top">${backBtn()}<h1 class="title">Données personnelles</h1></div>
  <div class="pad stack legal" style="gap:12px;margin-top:8px">
  <p><b>En bref :</b> sans compte, tout reste sur ton appareil. Avec un compte, on garde ton e-mail et ta collection, uniquement pour te les rendre sur tes appareils. On ne les vend pas et on ne fait pas de publicité ciblée.</p>
  <h2 class="h2">Sans compte</h2><p>Ta collection, tes réglages et tes langues sont enregistrés dans ton navigateur (stockage local). Rien n’est envoyé à CallIt!. Effacer les données du site les supprime.</p>
  <h2 class="h2">Avec un compte gratuit</h2><p>Données gardées : ton adresse e-mail (pour te connecter par lien), et ta collection (cartes, scellés, langue, état, prix payé, date, note). Elles servent seulement à synchroniser ta collection entre tes appareils.</p>
  <p>Hébergement : Supabase, sur des serveurs situés dans l’Union européenne. Chaque compte ne peut lire que ses propres données (règles de sécurité de la base).</p>
  <p>Durée : tant que ton compte existe. Le bouton « Supprimer mon compte » efface immédiatement ton compte et toute ta collection en ligne.</p>
  <h2 class="h2">Tes droits (RGPD)</h2><p>Tu peux consulter, corriger, exporter (bouton « Exporter ma collection ») ou supprimer tes données à tout moment, et t’opposer à leur traitement. Tu peux aussi saisir le Garante privacy (garanteprivacy.it), l’autorité italienne dont dépend CallIt!, ou celle de ton pays (en France, la CNIL).</p>
  <h2 class="h2">Partager une analyse</h2><p>Si tu touches « Partager mon analyse », l’image préparée (photos de la carte, mesures et verdict) et le nom de la carte sont envoyés à CallIt! pour créer un lien court (callitcards.com/xxxxx). Sans compte, le lien, l’image et les avis restent en ligne 7 jours, puis sont effacés automatiquement. Si tu es connecté à ton compte CallIt!, le lien y est rattaché et gardé (tes 50 dernières analyses partagées, dans « Mes analyses ») ; ton nom et ton e-mail n’apparaissent jamais sur la page. Tu peux effacer une analyse à tout moment, et tout est effacé quand tu supprimes ton compte.</p><p>Avis des visiteurs (si tu le demandes) : les visiteurs du lien peuvent pointer des défauts sur les photos, voter, donner une note, ajuster le centrage ou dire un doute sur l’authenticité (que toi seul vois). Pour qu’une personne ne donne qu’un avis, son appareil garde un nombre tiré au hasard ; CallIt! n’en garde qu’une empreinte, sans nom, sans e-mail ni adresse IP. Ces avis sont effacés avec le lien. Si tu es connecté à ton compte CallIt! en donnant un avis, il est rattaché à ton compte : ton pseudo des Salles (si tu en as un) et ton rang apparaissent à côté de tes votes, et les défauts confirmés te rapportent des points de participation (classement du mois). Tes points et ta place au classement sont effacés avec ton compte.</p>
  <h2 class="h2">En voyage (boutiques de cartes)</h2><p>Pour trouver les boutiques autour d’une ville, le nom de la ville que tu tapes est envoyé à OpenStreetMap (services Nominatim et Overpass). Si tu choisis « Autour de moi », ta position est d’abord arrondie à environ 1 km, envoyée seulement pour cette recherche et jamais conservée. Tes étiquettes et ton passeport restent sur ton appareil. CallIt! n’enregistre que des commerces, jamais l’adresse d’un particulier.</p>
  <h2 class="h2">Devenir testeur de l’appli</h2><p>Si tu t’inscris comme testeur, on garde l’adresse e-mail que tu donnes, ton téléphone (Android ou iPhone), ton pays et la langue de l’appli. L’adresse sert seulement à t’ajouter au test de l’appli sur Google Play (ou sur l’App Store) et à te prévenir. Elle est effacée à la fin des tests, ou plus tôt sur simple demande à request@callitcards.com.</p>
  <h2 class="h2">Signaler un bug ou une idée</h2><p>Si tu nous écris depuis l’appli, on reçoit ton texte, ta capture d’écran si tu en ajoutes une, la page ouverte, la langue de l’appli et le type d’appareil (et ton compte si tu es connecté). Ces messages servent seulement à corriger et améliorer CallIt!. Ils sont effacés après traitement, au plus tard au bout d’un an.</p>
  <h2 class="h2" id="salles">Social (bêta)</h2><p>Rien n’est public tant que tu ne publies pas. Pour participer, tu choisis un pseudo (le seul nom que les autres voient) et tu confirmes avoir 15 ans ou plus (16 ans en Allemagne, aux Pays-Bas, en Irlande, au Luxembourg, en Slovaquie, en Hongrie, en Roumanie, en Croatie et en Pologne, comme le veut leur loi). Ce que tu publies (photos de cartes ou de classeurs, analyses, ta salle 3D sans aucun prix, textes), tes « j’aime », tes votes « À grader ? », tes commentaires, tes abonnements et tes blocages sont gardés sur Supabase (Union européenne). Tes votes sont visibles sur ton profil, pour le score « Bon œil ». Les photos sont redessinées sur ton appareil avant l’envoi : leur position GPS et leurs autres informations sont retirées.</p>
  <p>Règles : pas d’insulte, de harcèlement, de contenu choquant, d’arnaque, ni d’adresse, de téléphone, d’e-mail ou de lien (refusés automatiquement). Chacun peut signaler une publication, un commentaire, une salle ou un profil. Après 3 signalements, le contenu est masqué en attendant notre décision ; nous pouvons le retirer et suspendre un compte. Si ton contenu est retiré, écris-nous pour en connaître la raison ou contester : <a href="mailto:request@callitcards.com">request@callitcards.com</a>.</p>
  <p>Durée : tant que la publication ou ton compte existe. Supprimer une publication efface ses photos, ses votes et ses commentaires ; supprimer ton compte efface tout.</p>
  <h2 class="h2">Services tiers</h2><p>Images des cartes : TCGdex, pokemontcg.io et CardCorpus (cardcorpus.com, licence CC BY 4.0) (ton navigateur les charge directement). Prix : fichiers publics de Cardmarket. Taux de change : Banque centrale européenne. Les liens vers Cardmarket ou eBay ouvrent leur site, avec leurs propres règles. Tout lien partenaire est signalé.</p>
  <h2 class="h2">Responsable</h2><p>L’éditeur de CallIt!. Contact : <a href="mailto:request@callitcards.com">request@callitcards.com</a>.</p>
  <p class="small">Mise à jour : ${new Date('2026-11-29').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>${tabs('')}`;
}

/* ---------- Liste d'envies : un cœur sur les cartes et les scellés, rangée en dossiers ---------- */
// wish = { folders: [{id, name}], items: [{id, key, folder, max, lang, added}] } ; key = clé de carte ou « sealed:<id> »
let wish = load('wish', { folders: [{ id: 'f0', name: 'Mes envies' }], items: [] });
wish = { folders: cleanList(wish && wish.folders, 'folder'), items: cleanList(wish && wish.items, 'wish') };
if (!wish.folders.length) wish.folders.push({ id: 'f0', name: 'Mes envies' });
const saveWish = () => { save('wish', wish); syncSoon(); };
const wished = key => wish.items.find(x => x.key === key);
let lastFolder = load('lastFolder', 'f0');
function heartBtn(key, big) {
  const on = !!wished(key);
  return `<span class="heart${on ? ' on' : ''}${big ? ' big' : ''}" role="button" tabindex="0" data-act="heart" data-key="${esc(key)}" aria-pressed="${on}" aria-label="${on ? 'Retirer de mes envies' : 'Ajouter à mes envies'}">${icon('heart', big ? 22 : 16)}</span>`;
}
function toggleWish(key) {
  const it = wished(key);
  if (it) { wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); saveWish(); toast('Retirée de tes envies'); render(); return; }
  const f = wish.folders.find(x => x.id === lastFolder) || wish.folders[0];
  wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) });
  saveWish(); render();
  toastAction(F('Ajoutée à « {0} »', f.name), 'Ranger', () => openWishSheet(key));
}
// Bouton Partager de la fiche : le lien de la fiche, ou « Je cherche cette carte » (état, langues, prix max, image pour les groupes)
function shareChoice(key) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(F('Partager'))}</b>
  <button class="btn" value="fiche">${icon('share', 16)} ${esc(F('Le lien de la fiche'))}</button>
  <button class="btn primary" value="cherche">${icon('search', 16)} ${esc(F('Je cherche cette carte'))}</button>
  <div class="small">${esc(F('« Je cherche » fait une image et un lien à poster dans les groupes, avec l’état et les langues que tu acceptes.'))}</div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => {
    const v = d.returnValue; d.remove();
    if (v === 'cherche') window.CallItCherche.open(key);
    else if (v === 'fiche') { const b = document.createElement('button'); b.dataset.act = 'fshare'; b.dataset.key = key; b.dataset.direct = '1'; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); }
  });
  d.showModal();
}
function toastAction(msg, label, fn, duree) {
  toast(msg); const t = document.querySelector('.toast'); if (!t) return;
  if (duree) { clearTimeout(toastT); toastT = setTimeout(() => toastSortie(t), duree); } // une question laisse le temps de répondre
  const b = document.createElement('button'); b.className = 'toast-btn'; b.textContent = label; b.onclick = () => { t.remove(); fn(); }; t.appendChild(b);
}
function wishLabel(key) {
  if (key.startsWith('sealed:')) { const x = SEALED && SEALED.byId.get(+key.slice(7)); return x ? sealNom(x) : 'Produit scellé'; }
  const c = BYKEY.get(key); return c ? cardName(c) + ' · ' + setName(c.set) : key;
}
// Changer de monnaie (ou de pays) : ce qui est déjà tapé garde sa valeur (avant, un prix max de 40 € devenait 40 $, 24/12/2026).
// Les écrans qui gardent leurs propres montants (budget d'un set, annonce en cours) écoutent « callit:monnaie ».
function changeMonnaie(avant) {
  const xs = wish.items.filter(x => x.max != null && !x.cur);
  if (xs.length) { xs.forEach(x => { x.cur = avant; }); saveWish(); }
  window.dispatchEvent(new CustomEvent('callit:monnaie', { detail: { avant } }));
}
function openWishSheet(key) {
  const it = wished(key); if (!it) return;
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(wishLabel(key))}</b>
  <label class="field">Dossier<select name="folder">${wish.folders.map(f => `<option value="${f.id}" ${f.id === it.folder ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}<option value="__new">+ Nouveau dossier…</option></select></label>
  <label class="field" data-new style="display:none">Nom du nouveau dossier<input name="fname" maxlength="40" placeholder="${PKM ? 'ex. Évoli, Dracaufeu, Cadeaux' : esc(F('ex. {0}, Cadeaux', carteExemple('', true)))}"></label>
  <label class="field">${F('Prix maximum ({0}, facultatif)', esc(userCur()))}<input name="max" inputmode="decimal" placeholder="ex. 40" value="${it.max != null ? String(wishMax(it)).replace('.', ',') : ''}"></label>
  <div class="btns"><button class="btn" value="delete">Retirer</button><button class="btn primary" value="ok">Enregistrer</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  f.folder.addEventListener('change', () => { f.querySelector('[data-new]').style.display = f.folder.value === '__new' ? '' : 'none'; });
  d.addEventListener('close', () => {
    if (d.returnValue === 'ok') {
      let fid = f.folder.value;
      if (fid === '__new') { const name = f.fname.value.trim() || 'Nouveau dossier'; fid = 'f' + Date.now().toString(36); wish.folders.push({ id: fid, name }); }
      const m = parseFloat(String(f.max.value).replace(/\s/g, '').replace(',', '.'));
      it.folder = fid; it.max = isNaN(m) ? null : m; it.cur = isNaN(m) ? null : userCur(); lastFolder = fid; save('lastFolder', fid); saveWish(); toast('Enregistré'); render();
    } else if (d.returnValue === 'delete') { wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); saveWish(); render(); }
    d.remove();
  });
  d.showModal();
}
let wishFolder = '';
function viewWish() {
  // Les envies du jeu ouvert ; celles des autres jeux sont derrière la rangée des jeux. Un dossier qui n'a que des envies d'un autre
  // jeu n'est pas montré ici (un dossier encore vide l'est partout).
  const ici = [], ailleurs = new Set();
  for (const x of wish.items) if (gameOf(x.key) === GAME) ici.push(x); else ailleurs.add(x.folder);
  const folders = wish.folders.map(f => [f, ici.filter(x => x.folder === f.id)]).filter(([f, xs]) => xs.length || !ailleurs.has(f.id));
  const cur = folders.find(([f]) => f.id === wishFolder) || null;
  const list = cur ? cur[1] : ici;
  const head = `<div class="top"><h1 class="title">${F('Ma collection')}</h1></div>${gamesRow(wish.items.map(x => [gameOf(x.key), 1]))}${colTabs('envies')}`;
  if (!ici.length) return head + videRiche({ demo: 'envies', titre: wish.items.length ? esc(F('Aucune carte de {0} dans tes envies', GI.name)) : F('Les cartes que tu veux'), texte: `${tr('Touche le cœur')} ${icon('heart', 14)} ${tr('sur une carte ou un produit scellé pour l’ajouter ici. Tu pourras ensuite la ranger en dossiers et fixer un prix maximum.')}`,
    points: [F('Les annonces sous ta limite de prix'), F('Les enchères qui finissent bientôt')], actions: [['#/recherche', tr('Chercher une carte'), true]] }) + tabs('collection');
  if ([...new Set(list.filter(x => x.key.startsWith('sealed:')))].length && !SEALED) loadSealed();
  const cards = list.map(x => [x, BYKEY.get(x.key)]).filter(r => r[1]), seals = list.filter(x => x.key.startsWith('sealed:'));
  const total = cards.reduce((s, [, c]) => s + (price(c) || 0), 0) + (SEALED ? seals.reduce((s, x) => { const y = SEALED.byId.get(+x.key.slice(7)); return s + (y ? sPrice(y) || 0 : 0); }, 0) : 0);
  return head + `<div class="pad chips scroll" style="margin-top:12px"><button class="chip ${!cur ? 'on' : ''}" data-act="wf" data-v="">Tout (${ici.length})</button>${folders.some(([f]) => f.id !== 'f0') ? folders.map(([f, xs]) => `<button class="chip ${cur && cur[0].id === f.id ? 'on' : ''}" data-act="wf" data-v="${f.id}">${esc(f.name)} (${xs.length})</button>`).join('') : '' /* un seul dossier (celui de départ) : même contenu que « Tout », pas de doublon (11/12/2026) */}<button class="chip" data-act="wfnew">+ Dossier</button></div>
  <div class="pad between" style="margin-top:10px"><span class="sub">${list.length} envie${list.length > 1 ? 's' : ''}${total ? ` · environ ${eur(total)} au total` : ''}</span>${cur && cur[0].id !== 'f0' ? `<span class="row" style="gap:6px"><button class="btn small" data-act="wfren" data-v="${cur[0].id}">Renommer</button><button class="btn small" data-act="wfdel" data-v="${cur[0].id}">Supprimer</button></span>` : ''}</div>
  ${cards.length > 1 ? '<div id="lv-box" hidden></div>' : ''}
  ${cards.length ? `<div class="grid" style="margin-top:10px">${cards.map(([x, c]) => tile(c, { meta: (price(c) ? eurC(price(c)) : 'sans cote') + (x.max != null ? ' · max ' + money(wishMax(x)) : ''), pour: window.CallItClasseurs && CallItClasseurs.pour ? CallItClasseurs.pour(c.key) : '' })).join('')}</div>` : ''}
  ${seals.length && SEALED ? `<div class="sect"><h2 class="h2">Scellés</h2></div><div class="list">${seals.map(x => { const y = SEALED.byId.get(+x.key.slice(7)); return y ? sealedRow(y, x.max != null ? 'max ' + money(wishMax(x)) : '') : ''; }).join('')}</div>` : ''}
  <div class="pad" style="margin-top:14px"><div class="note">Touche le cœur pour retirer une envie. Sur la fiche d’une carte, « Ranger » choisit le dossier et le prix max.</div></div>${tabs('collection')}`;
}
// « Mes decks » seulement pour ceux qui jouent (Jérémie, 12/12/2026 : la plupart des collectionneurs ne jouent pas) :
// case « Je joue aussi » dans le menu ⋯ de Ma collection, ou dès qu'on a un deck.
const showDecks = () => !!S.joue || myDecks.length > 0;
const colTabs = cur => `<div class="pad"><div class="ce-seg" role="tablist" aria-label="${esc(F('Ma collection'))}">${[['col', '#/collection', 'Mes cartes'], ['envies', '#/envies', 'Mes envies'], ['classeurs', '#/classeurs', 'Mes classeurs'], ['decks', '#/decks', 'Mes decks']].filter(([k]) => k !== 'decks' || cur === 'decks' || showDecks()).map(([k, h, l]) => `<a role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" href="${h}">${esc(F(l))}</a>`).join('')}</div></div>`;

/* Liste des illustrateurs */
let artistsIdx = null, artistSort = 'pop', artistQ = '', artistShown = 30;
const illClean = n => n.replace(/\\/g, '').replace(/"([^"]*)"/g, '« $1 »').replace(/"/g, '').replace(/\s+/g, ' ').trim();
const illKey = n => norm(illClean(n)).replace(/[.«»]/g, '').replace(/\s+/g, ' ').trim();
// Regroupe les illustrateurs (variantes de casse fusionnées) avec leur carte la plus chère
function artistIndex() {
  if (artistsIdx) return artistsIdx;
  const m = new Map();
  DB.ills.forEach((name, i) => {
    if (!name || /^(n\/a|none|unknown)$/i.test(name.trim())) return;
    const k = illKey(name); if (!m.has(k)) m.set(k, { key: k, name: illClean(name), idx: new Set(), n: 0, value: 0, top: null, topAny: null });
    m.get(k).idx.add(i);
  });
  const byIdx = new Map(); for (const a of m.values()) for (const i of a.idx) byIdx.set(i, a);
  for (const c of CARDS) {
    const a = byIdx.get(c.i); if (!a) continue;
    a.n++; const p = venteP(c); a.value += p;
    if (c.set.reg === 'en' && (!a.top || p > venteP(a.top))) a.top = c;
    if (!a.topAny || p > venteP(a.topAny)) a.topAny = c;
  }
  artistsIdx = { list: [...m.values()].filter(a => a.n), byKey: m };
  return artistsIdx;
}
function viewArtists() {
  const { list } = artistIndex();
  const q = illKey(artistQ);
  let rows = q ? list.filter(a => a.key.includes(q)) : list.slice();
  if (artistSort === 'az') rows.sort((a, b) => a.key.localeCompare(b.key, 'fr', { sensitivity: 'base' }));
  else if (artistSort === 'nb') rows.sort((a, b) => b.n - a.n);
  else rows.sort((a, b) => b.value - a.value);
  const sorts = [['pop', 'Les plus populaires'], ['az', 'A à Z'], ['nb', 'Nombre de cartes']];
  let letter = '';
  const total = rows.length; rows = rows.slice(0, artistShown);
  const hero = artistSort === 'pop' && !q && rows.length ? rows[0] : null;
  const html = rows.map((a, i) => {
    if (hero && i === 0) return '';
    const c = a.top || a.topAny; const L = /[a-z]/.test(a.key[0]) ? a.key[0].toUpperCase() : '#';
    const head = artistSort === 'az' && L !== letter ? (letter = L, `<div class="small letter" style="font-weight:700;padding:10px 4px 0">${esc(L)}</div>`) : '';
    return head + `<a class="line artist" href="${artistHref(a.name)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${artistSort === 'pop' && !q ? (i + 1) + '. ' : ''}${esc(a.name)}</b><span>${F(a.n > 1 ? '{0} cartes · la plus chère : {1}' : '{0} carte · la plus chère : {1}', a.n, esc(cardName(c)))}</span></span><span class="px"><b class="num" style="font-size:var(--t-m)">${venteP(c) > 0 ? eurC(venteP(c)) : '—'}</b><span>sa carte max</span></span></a>`;
  }).join('');
  return `<div class="top top-start">${backBtn()}<h1 class="title">Illustrateurs</h1></div>
  <div class="pad" style="padding-top:4px"><label for="aq" class="sr">Chercher un illustrateur</label><input id="aq" class="search" type="search" autocomplete="off" placeholder="Chercher un illustrateur…" value="${esc(artistQ)}"></div>
  <div class="pad chips scroll" style="padding-top:12px;padding-bottom:4px">${sorts.map(([k, l]) => `<button class="chip ${artistSort === k ? 'on' : ''}" data-act="asort" data-v="${k}">${l}</button>`).join('')}</div>
  ${follows.length && !q ? `<div class="pad stack" style="gap:8px;margin-top:6px"><div class="small" style="font-weight:600">${tr('Mes artistes')}</div><div class="chips wrap">${follows.map(f => `<a class="chip" href="${artistHref(f)}">${esc(f)}</a>`).join('')}</div></div>` : ''}
  ${artistSort === 'pop' ? '<p class="pad small" style="margin:4px 0 10px">Classés par cote totale de leurs cartes sur Cardmarket.</p>' : '<div style="height:8px"></div>'}
  ${hero ? artistHero(hero) : ''}
  <div class="list artists">${html || '<div class="note">Aucun illustrateur trouvé.</div>'}</div>
  ${total > artistShown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="amore">Voir plus (${total - artistShown} restants)</button></div>` : ''}${tabs('')}`;
}

// N° 1 du classement en vitrine : sa carte la plus chère en grand, ses 4 suivantes à côté (une par nom de carte)
function artistHero(a) {
  const seen = new Set(), best = [];
  CARDS.filter(c => a.idx.has(c.i) && venteP(c) > 0).sort((x, y) => venteP(y) - venteP(x)).forEach(c => { const k = c.n.en; if (best.length < 5 && !seen.has(k)) { seen.add(k); best.push(c); } });
  if (!best.length) return '';
  const [top, ...rest] = best, href = c => '#/carte/' + encodeURIComponent(c.key);
  return `<section class="ill-hero pad"><div class="ih-in">
    <div class="ih-st"><div class="aa-bg"></div><a class="ih-big" href="${href(top)}">${cimg(top, { big: true })}</a></div>
    <div class="ih-txt">
      <h2 class="ih-name"><a href="${artistHref(a.name)}">1. ${esc(a.name)}</a></h2>
      <p class="ih-sub">${F('{0} cartes · cote totale {1}', a.n, eur(a.value))}</p>
      <p class="ih-max"><a href="${href(top)}">${esc(cardName(top))}</a> <span>${esc(setName(top.set))}</span> <b class="num">${eurC(venteP(top))}</b></p>
      ${rest.length ? `<div class="ih-row">${rest.map(c => `<a href="${href(c)}" title="${esc(cardName(c))}">${cimg(c)}<span class="num">${eurC(venteP(c))}</span></a>`).join('')}</div>` : ''}
      <div class="ih-btns"><a class="btn primary" href="${artistHref(a.name)}">${tr('Voir ses cartes')}</a>${followBtn(a.name).replace(' primary', '')}</div>
    </div></div></section>`;
}
/* Fiche d'un illustrateur : ses cartes, ses plus belles, celles qui me manquent ; « Suivre » (gardé sur l'appareil) */
let follows = load('follows', []).filter(x => typeof x === 'string').slice(0, 200);
const isFollowed = name => follows.some(f => illKey(f) === illKey(name));
function toggleFollow(name) {
  if (isFollowed(name)) follows = follows.filter(f => illKey(f) !== illKey(name));
  else { follows.push(name); toast(F('Tu suis {0}', name)); }
  save('follows', follows); render();
}
const artistHref = name => '#/illustrateur/' + encodeURIComponent(name);
function followBtn(name, small) {
  const on = isFollowed(name);
  return `<button class="btn${small ? ' small' : ''}${on ? '' : small ? ' primary ink' : ' primary'} followbtn" data-act="follow" data-v="${esc(name)}" aria-pressed="${on}">${on ? icon('check', 16) + ' ' + tr('Suivi') : '+ ' + tr('Suivre')}</button>`;
}
// Liens officiels des artistes (data/artistes.json, vérifiés à la main) : chargés à la première fiche ouverte
let ARTLINKS = null;
function loadArtLinks() {
  if (ARTLINKS) return; ARTLINKS = {};
  fetch('data/artistes.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).then(d => { ARTLINKS = {}; for (const [k, v] of Object.entries(d)) if (k[0] !== '_') ARTLINKS[illKey(k)] = v; if (location.hash.startsWith('#/illustrateur/')) render(); }).catch(() => {});
}
const ARTNET = [['instagram', 'Instagram'], ['x', 'X'], ['bluesky', 'Bluesky'], ['pixiv', 'pixiv'], ['site', 'Site officiel']];
// Petits logos d'une seule couleur (celle du texte), à côté du nom du réseau
const NET_ICON = {
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
  x: '<path d="M4.5 4h4.2l10.8 16h-4.2zM19.5 4l-6.2 7M10.7 13l-6.2 7"/>',
  bluesky: '<path d="M12 11.2C10.4 8 7 4.6 4.6 4.6c-1.8 0-1.6 2.6-1 5 .6 2.3 2.8 3.2 5.3 2.8-3.6.8-4.2 3.2-2 5.2 3 2.6 4.4-.8 5.1-3 .7 2.2 2.1 5.6 5.1 3 2.2-2 1.6-4.4-2-5.2 2.5.4 4.7-.5 5.3-2.8.6-2.4.8-5-1-5C17 4.6 13.6 8 12 11.2z"/>',
  pixiv: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 17V8h3.2a2.8 2.8 0 0 1 0 5.6H9.5"/>',
  site: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>'
};
const netIcon = k => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NET_ICON[k] || NET_ICON.site}</svg>`;
function artistLinks(a) {
  const l = ARTLINKS && ARTLINKS[a.key]; if (!l) return '';
  const items = ARTNET.filter(([k]) => /^https:\/\//.test(l[k] || ''));
  return items.length ? `<div class="pad artist-links"><div class="chips wrap">${items.map(([k, n]) => `<a class="chip netchip" data-net="${k}" href="${esc(l[k])}" target="_blank" rel="noopener">${netIcon(k)}${n}</a>`).join('')}</div><div class="small" style="margin-top:6px">${tr('Comptes officiels de l’artiste · liens externes')}</div></div>` : '';
}
let artSort = 'prix', artMissing = false, artShown = 48;
function viewArtist(name) {
  const a = artistIndex().byKey.get(illKey(name || ''));
  if (!a) return `<div class="top">${backBtn()}</div>${impasse('Illustrateur introuvable.', [['#/illustrateurs', 'Voir les illustrateurs']])}${tabs('')}`;
  loadArtLinks();
  const all = CARDS.filter(c => a.idx.has(c.i) && !isHidden(c));
  const mine = new Set(collection.map(it => it.key));
  const owned = all.filter(c => mine.has(c.key)).length;
  const years = all.map(c => year(c.set)).filter(Boolean).sort();
  const best = all.filter(hasImg).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 6);
  const sorts = [['prix', 'Plus chères'], ['recent', 'Plus récentes'], ['ancien', 'Plus anciennes']];
  const SORT = { prix: (x, y) => (price(y) || 0) - (price(x) || 0), recent: (x, y) => (y.set.date || '').localeCompare(x.set.date || ''), ancien: (x, y) => (x.set.date || '9').localeCompare(y.set.date || '9') };
  const list = (artMissing ? all.filter(c => !mine.has(c.key)) : all).slice().sort(SORT[artSort]);
  const shownList = list.slice(0, artShown);
  return `<div class="top">${backBtn()}<h1 class="title">${esc(a.name)}</h1></div>
  <div class="artist-head pad">
    <div class="artist-id">
      <p class="sub artist-facts">${F(a.n > 1 ? '{0} cartes' : '{0} carte', a.n)}${years.length ? ' · ' + (years[0] === years[years.length - 1] ? years[0] : years[0] + '–' + years[years.length - 1]) : ''}${owned ? ' · ' + F(owned > 1 ? '{0} dans ma collection' : '{0} dans ma collection', owned) : ''}</p></div>
    ${followBtn(a.name)}
  </div>
  ${artistLinks(a)}
  ${best.length >= 3 ? `<div class="sect"><h2 class="h2">${tr('Ses cartes les plus cotées')}</h2></div><div class="hrow hero artist-best" style="padding-bottom:18px">${best.map(c => tile(c, { big: true, eager: true, meta: setName(c.set) + (price(c) ? ' · ' + eurC(price(c)) : '') })).join('')}</div>` : ''}
  <div class="sect between"><h2 class="h2">${tr('Toutes ses cartes')}</h2><span class="sub">${list.length.toLocaleString(LOCALE)}</span></div>
  <div class="pad chips scroll" style="padding-bottom:12px">${sorts.map(([k, l]) => `<button class="chip${artSort === k ? ' on' : ''}" data-act="artsort" data-v="${k}">${tr(l)}</button>`).join('')}<button class="chip${artMissing ? ' on' : ''}" data-act="artmissing" aria-pressed="${artMissing}">${tr('Celles que je n’ai pas')}</button></div>
  ${shownList.length ? `<div class="grid">${shownList.map(c => tile(c, { meta: setName(c.set) + ' · ' + (price(c) ? eurC(price(c)) : year(c.set)) })).join('')}</div>` : `<div class="pad"><div class="note">${tr('Tu as toutes ses cartes.')}</div></div>`}
  ${list.length > artShown ? `<div class="pad" style="margin-top:14px"><button class="btn" data-act="artmore">${F('Voir plus ({0})', list.length - artShown)}</button></div>` : ''}
  <div style="height:20px"></div>${tabs('')}`;
}
/* Accueil Galerie : les cartes récentes des artistes suivis, celles que je n'ai pas */
function followedBlock() {
  if (!follows.length) return '';
  const idx = artistIndex(), mine = new Set(collection.map(it => it.key)), set = new Set();
  for (const f of follows) { const a = idx.byKey.get(illKey(f)); if (a) a.idx.forEach(i => set.add(i)); }
  const cs = CARDS.filter(c => set.has(c.i) && !mine.has(c.key) && hasImg(c) && !isHidden(c)).sort((x, y) => (y.set.date || '').localeCompare(x.set.date || '')).slice(0, 12);
  if (!cs.length) return '';
  return `<div class="sect between"><h2 class="h2">${tr('Mes artistes')}</h2><a class="sub" href="#/illustrateurs">${follows.length > 1 ? F('{0} suivis', follows.length) : F('{0} suivi', follows.length)}</a></div><p class="pad small" style="margin:0 0 8px">${tr('Leurs cartes récentes que tu n’as pas.')}</p><div class="hrow" style="padding-bottom:18px">${cs.map(c => tile(c, { meta: ill(c) })).join('')}</div>`;
}

/* Prix sur la fiche : cote du jour + mini-courbe des moyennes (30 j, 7 j, hier, aujourd'hui) */
// Carte de récompense absente de Cardmarket (Pikachu Illustrator…) : pas de cote, et les annonces eBay bon marché sont
// des reproductions : pas de résumé des prix eBay, une seule mise en garde dans le bloc Prix (04/12/2026)
const evRare = c => PKM && !!c.pr && !c.cm; // pr : carte de récompense (tournoi, concours), outils/evenements_promos.py
function priceSection(c, inTab) {
  if (evRare(c)) return `<div class="sect"><h2 class="h2">Prix</h2></div><div class="pad"><div class="note"><b>${tr('Attention aux reproductions')}</b><br>${tr('Les annonces bon marché de cette carte sont presque toujours des copies. Achète-la gradée, ou vérifie-la avant de payer.')}</div></div>`;
  if (!c.p || (PKM && !quote(c))) return `<div class="sect"><h2 class="h2">Prix</h2></div><div class="pad"><div class="note">${F(!PKM ? 'Pas encore de cote {0} pour cette impression.' : c.set.reg === 'ja' ? 'Pas encore de cote {0} pour cette carte (les cartes asiatiques sont moins suivies).' : 'Pas encore de cote {0} pour cette carte.', esc(SRCc(c)))}${c.cml ? ' ' + F('Sur Cardmarket, la version la moins chère de cette carte est à {0}.', eur(c.cml)) : ''}</div></div>`;
  if (PKM) return coteSection(c);
  const low = pf(c, 'low'), trd = pf(c, 'trend'), a30 = pf(c, 'avg30'), a7 = pf(c, 'avg7'), a1 = pf(c, 'avg1'), holo = pf(c, 'trendHolo');
  const main = trd != null ? trd : low;
  const steps = [['Moy. 30 j', a30], ['Moy. 7 j', a7], ['Hier', a1], ['Aujourd’hui', trd]].filter(x => x[1] != null && x[1] > 0);
  const chart = steps.length >= 2 ? `<div class="steps">${steps.map(([l, v]) => `<div><div class="lab">${l}</div><div class="num">${eur(v)}</div></div>`).join('')}</div>` : '';
  const delta = a30 ? (main - a30) / a30 : null;
  return `<div class="sect between"><h2 class="h2">Prix</h2><span class="sub">${esc(SRCc(c))}${SRCc(c) === 'Cardmarket' ? ', ' + tr('toutes langues') : ' (' + tr('États-Unis') + ')'}</span></div>
  <div class="pad stack">
    <div class="prices">${trd != null ? `<div><div class="lab">Tendance</div><div class="val num">${eur(main)}</div></div>` : ''}<div><div class="lab">Prix bas</div><div class="val num">${eur(low)}</div></div>${inTab ? '' : `<div><div class="lab">Sur 30 jours</div><div class="val num ${delta == null ? '' : delta >= 0 ? 'gain' : 'loss'}">${delta == null ? '—' : (delta >= 0 ? '+' : '') + Math.round(delta * 100) + ' %'}</div></div>`}</div>
    <div class="panel">${chart || `<div class="small">${trd == null ? 'Cardmarket ne calcule pas encore de tendance pour cette carte : seul le prix le plus bas en vente est connu.' : 'Pas assez de ventes récentes pour comparer.'}</div>`}
      ${holo ? `<div class="small" style="margin-top:6px">${F('Version reverse / holo : {0}', eur(holo))}</div>` : ''}
      ${eurNote(main) ? `<div class="small" style="margin-top:4px">${eurNote(main)} · taux ${RATES.approx ? 'approximatif' : 'BCE du ' + fdate(RATES.date)}</div>` : ''}
      ${(() => { const r = setRank(c); return r && r.of >= 5 ? `<div class="small" style="margin-top:6px">${F('Rang dans le set : {0} sur {1} cartes cotées · cote médiane du set {2}', `${r.rank}<sup>${ordSuffix(r.rank)}</sup>`, r.of, eur(r.median))}</div>` : ''; })()}
      <div class="small" style="margin-top:6px">${SRCc(c) === 'Cardmarket' ? `Guide de prix Cardmarket du ${fdate(priceDate())} : une seule cote, toutes langues et tous états confondus.` : F('Prix de cette impression sur {0} (marché américain), converti depuis le dollar.', esc(SRCc(c))) + (c.cml ? ' ' + F('Sur Cardmarket, la version la moins chère de cette carte (toutes impressions) est à {0}.', eur(c.cml)) : '')}</div></div>
  </div>`;
}
function upcomingSections(c) {
  return `<div class="sect"><h2 class="h2">Historique des prix</h2></div>
  <div class="pad"><div class="panel stack" style="gap:6px" id="hist" data-cm="${c.cm || ''}" data-key="${esc(c.key)}">${c.cm ? '<div class="small">Chargement de l’historique…</div>' : '<div class="small">Pas d’historique : cette carte n’est pas sur Cardmarket.</div>'}</div></div>
`;
}

/* Annonces eBay en cours (fiche, onglet Prix) : lues par le serveur CallIt! (cloudflare/ebay.js, API Browse d'eBay,
   compte développeur accepté le 04/12/2026). Ce sont des PRIX DEMANDÉS, pas des ventes : eBay ne donne les ventes
   qu'avec Marketplace Insights, sur demande. Le bloc reste caché tant que le serveur ne répond pas.
   Promo d'événement sans fiche Cardmarket (Pikachu Illustrator…) : pas de résumé des prix, les moins chères sont des
   reproductions (« dès 3 € » vu le 04/12/2026) ; une phrase de prudence à la place (Jérémie, 04/12/2026). */
const ebayQuery = (c, l) => PKM ? ebayNomPkm(c, l) : (c.n.en || cardName(c)) + ' ' + c.num + (GAME === 'mtg' ? ' ' + c.set.name.en : '');
function ebayNomPkm(c, l) {
  const nom = nomVente(c, l), num = c.nn ? '' : numLabel(c);
  if (latin(nom)) return nom + (num ? ' ' + num : '');
  const o = nomsTraduits(c), t = o && (o[l] || o[UI] || o.en);
  if (t) return t + (num ? ' ' + num : '');
  const sc = setCode(c.set);
  return sc && num && !num.includes(sc) ? sc + ' ' + num : nom + (num ? ' ' + num : '');
}
// Pour le serveur : le nom dans toutes les langues de la carte, « (Charizard, Dracaufeu, Glurak) 199/165 » (eBay lit les
// parenthèses comme « l'un ou l'autre »), sans « ex », « GX »… : 5 annonces avec le seul nom anglais sur eBay.fr, 67 ainsi (04/12/2026).
/* Carte japonaise (ou asiatique) sans nom latin : les vendeurs européens écrivent le nom anglais (« Eevee & Snorlax GX
   297/SM-P »). Avec le nom japonais, 0 annonce ; avec « Eevee Snorlax 297/SM-P », 128 sur eBay.it (20/12/2026).
   Noms repris des cartes qui ont à la fois le nom japonais et des noms latins, ou de l'espèce (n° de Pokédex) ;
   les duos/trios (« イーブイ&カビゴンGX ») sont traduits morceau par morceau. */
const EB_LANGS = ['en', 'fr', 'de', 'it', 'es'];
const ebSuffixe = n => n.replace(/(?:[-\s]+|(?<=[^\x00-\x7f]))(ex|EX|GX|V|VMAX|VSTAR|V-UNION|δ|☆|LV\.X|BREAK|LEGEND|◇|プリズムスター)$/u, '').trim();
let EB_TRAD = null;
function ebTrad() {
  if (EB_TRAD && EB_TRAD.c === CARDS) return EB_TRAD;
  const parJa = new Map(), parDex = new Map(), jaDex = new Map();
  const compte = (m, k, l, v) => { const a = m.get(k) || m.set(k, {}).get(k); const b = a[l] || (a[l] = new Map()); b.set(v, (b.get(v) || 0) + 1); };
  for (const c of CARDS) {
    const n = c.n || {}, ja = n.ja && ebSuffixe(n.ja);
    if (ja && c.dex && !jaDex.has(ja)) jaDex.set(ja, c.dex);
    for (const l of EB_LANGS) { const v = n[l] && ebSuffixe(n[l]); if (!v || !latin(v)) continue; if (ja) compte(parJa, ja, l, v); if (c.dex) compte(parDex, String(c.dex), l, v); }
  }
  const meilleur = m => { const r = new Map(); for (const [k, a] of m) { const o = {}; for (const l in a) { let b = '', x = 0; for (const [v, k2] of a[l]) if (k2 > x) { b = v; x = k2; } o[l] = b; } r.set(k, o); } return r; };
  return (EB_TRAD = { c: CARDS, parJa: meilleur(parJa), parDex: meilleur(parDex), jaDex });
}
function nomsTraduits(c) {
  const n = c.n || {}, ja = n.ja || Object.values(n).find(v => v && !latin(v));
  if (!ja) return null;
  const t = ebTrad(), cle = ebSuffixe(ja);
  const part = p => t.parJa.get(p) || (t.jaDex.get(p) && t.parDex.get(String(t.jaDex.get(p)))) || null;
  let o = t.parJa.get(cle) || null;
  if (!o && /[&＆]/.test(cle)) { const ps = cle.split(/\s*[&＆]\s*/).map(p => part(ebSuffixe(p))); if (ps.every(Boolean)) { o = {}; for (const l of EB_LANGS) if (ps.every(x => x[l] || x.en)) o[l] = ps.map(x => x[l] || x.en).join(' '); } }
  if (!o && c.dex) o = t.parDex.get(String(c.dex)) || null;
  return o && Object.keys(o).length ? o : null;
}
const ebayApiQuery = c => {
  if (!PKM) return ebayQuery(c);
  let latins = EB_LANGS.map(l => c.n && c.n[l]).filter(Boolean);
  if (!latins.length) {
    const o = nomsTraduits(c); if (o) latins = EB_LANGS.map(l => o[l]).filter(Boolean);
    // Dresseur/Énergie sans traduction : le code du set + numéro (« SV4a 350/190 » : 207 annonces, « ナンジャモ 350/190 » : 3)
    else { const sc = setCode(c.set), nl = numLabel(c); if (sc && !c.nn && !nl.includes(sc)) return sc + ' ' + nl; }
  }
  const noms = [...new Set(latins.map(n => n.replace(/[-\s]+(ex|EX|GX|V|VMAX|VSTAR|V-UNION|δ|☆|LV\.X)$/u, '').replace(/[(),&]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
  // Promo à numéro en lettres (XY178, SWSH050, SM60) : le numéro seul, les vendeurs n'écrivent pas « XY178/211 » (0 annonce, 05/12/2026)
  const num = /[a-z]/i.test(c.num || '') && !c.np && !c.x ? c.num : numLabel(c);
  const q = n => (n.length > 1 ? '(' + n.join(', ') + ')' : n[0] || cardName(c)) + (c.nn ? '' : ' ' + num);
  while (noms.length > 1 && q(noms).length > 100) noms.pop(); // eBay lit au plus 100 caractères
  return q(noms);
};
const EBAY_ANN = new Map();
let EBAY_DERNIERE = ''; // clé de la dernière réponse eBay de la fiche (pour redessiner « Gradées » sans refaire la demande)
let gradEd1 = false; // bloc « Gradées » : 1re édition (true) ou illimitée, pour les cartes qui ont les deux
let ebayLang = load('ebayLang', ''); // langue choisie pour les annonces eBay (« » = toutes), gardée sur l'appareil
// Pays dont l'eBay est en Europe : on y regarde aussi eBay.fr, .it, .de, .es et .co.uk (« Moins cher ailleurs en Europe »)
const EBAY_EU = new Set(['fr', 'it', 'de', 'es', 'co.uk', 'befr', 'nl', 'at', 'ch', 'ie', 'pl']);
const enEur = (v, cur) => cur === 'EUR' ? v : (rate(cur) ? v / rate(cur) : null);
async function loadEbay() {
  const box = document.getElementById('fc-ebay'); if (!box || !box.dataset.q) return;
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, seal = box.dataset.s === '1', k = box.dataset.q + '|' + m + (SPORT_ON ? '|s' : '') + (seal ? '|scelle' : '') + '|' + ebayLang + '|' + box.dataset.v;
  let d = EBAY_ANN.get(k);
  if (d === undefined) {
    try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: box.dataset.q, m, sport: SPORT_ON ? '1' : '0', eu: EBAY_EU.has(m) ? '1' : '0', am: EBAY_EU.has(m) ? '0' : '1', l: ebayLang, v: box.dataset.v || '0', ...(seal ? { scelle: '1' } : {}) })); d = r.ok ? await r.json() : null; } catch (e) { d = null; }
    EBAY_ANN.set(k, d);
  }
  EBAY_DERNIERE = k;
  if (!document.body.contains(box) || !d || (!d.total && !ebayLang && !(d.enchere && d.enchere.url))) return;
  // Boutons de langue : celles qu'on trouve dans les annonces de ce site, avec leur nombre (eBay range la langue à part)
  const lg = (d.langues || []).filter(x => LANG[x.code] || x.code === 'zh');
  const nomL = c => tr(LANG[c] ? LANG[c].name : 'Chinois');
  const puces = lg.length > 1 || ebayLang ? `<div class="fc-ebay-langs">${[['', tr('Toutes')], ...lg.map(x => [x.code, (LANG[x.code] ? LANG[x.code].short : 'ZH') + ' ' + x.n, nomL(x.code)])].map(([c, t, nom]) => `<button class="chip${c === ebayLang ? ' on' : ''}" data-act="ebaylang" data-v="${c}"${nom ? ` title="${esc(nom)}" aria-label="${esc(nom)}"` : ''}>${esc(t)}</button>`).join('')}</div>` : '';
  const b = d.brutes || {}, g = d.gradees || {}, cur = d.devise;
  const ex = d.exemple && ebayLink(d.exemple.url);
  // Moins cher sur un autre eBay d'Europe (comparé en euros, au taux BCE du jour) : la meilleure, si elle bat celle d'ici
  const ici = d.exemple ? enEur(d.exemple.prix, cur) : null;
  const loin = (d.ailleurs || []).map(a => ({ ...a, e: enEur(a.prix, a.devise) })).filter(a => a.e != null && (ici == null || a.e < ici * 0.97)).sort((a, b) => a.e - b.e)[0];
  const lk = loin && ebayLink(loin.url);
  const rel = l => `target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}"`;
  // Petits dessins : carte nue (non gradée) et carte dans son boîtier de gradation (gradée)
  const PIC_NUE = '<svg class="fc-ebay-pic" viewBox="0 0 20 26" aria-hidden="true"><rect x="3" y="3" width="14" height="20" rx="1.6"/><rect x="5.5" y="6" width="9" height="7" rx=".6" class="f"/></svg>';
  const PIC_SLAB = '<svg class="fc-ebay-pic" viewBox="0 0 20 26" aria-hidden="true"><rect x="1.5" y="1" width="17" height="24" rx="1.8"/><rect x="3.5" y="3" width="13" height="4" rx=".5" class="f"/><rect x="4.5" y="9" width="11" height="14" rx="1"/></svg>';
  // Trois offres côte à côte (demande de Jérémie, 04/12/2026) : la moins chère non gradée, gradée, et ailleurs ;
  // chaque tuile ouvre l'annonce. Photo de l'annonce, prix, puis un repère discret (prix du milieu ou site).
  // Avis du vendeur : « ★ 99,8 % » (part d'avis positifs), le nombre d'avis au survol (demande de Jérémie, 05/12/2026)
  const avis = v => v && v.pc > 0 ? '★\u00a0' + (Math.round(v.pc * 10) / 10).toLocaleString(LOCALE) + '\u00a0%' : '';
  const avisT = v => v ? ' · ' + F('{0} % d’avis positifs ({1} avis)', (Math.round(v.pc * 10) / 10).toLocaleString(LOCALE), v.n) : '';
  const tuile = (lib, pic, o, devise, sous) => { if (!o) return ''; const l = ebayLink(o.url); return `<a class="fc-ebay-tuile" href="${esc(l.url)}" ${rel(l)} title="${esc((o.titre || '') + avisT(o.vendeur))}">
      <span class="small fc-ebay-lib">${pic || ''}<span>${esc(lib)}</span></span>
      <span class="fc-ebay-ph">${o.image ? `<img src="${esc(o.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="fc-ebay-noimg"></span>'}${o.vendeur ? `<span class="fc-ebay-avis">${esc(avis(o.vendeur))}</span>` : ''}</span>
      <b>${esc(moneyR(o.prix, devise))}</b><span class="small fc-ebay-sous">${esc(sous)}</span></a>`; };
  const tuiles = seal ? tuile(tr('Le moins cher'), '', d.exemple, cur, b.n > 1 ? F('en général {0}', moneyR(b.med, cur)) : '') : [tuile(tr('Non gradée'), PIC_NUE, d.exemple, cur, b.n > 1 ? F('en général {0}', moneyR(b.med, cur)) : ''),
    tuile(tr('Gradée'), PIC_SLAB, d.exempleGradee, cur, g.n > 1 ? F('en général {0}', moneyR(g.med, cur)) : ''),
    loin ? tuile(tr(EBAY_EU.has(m) ? 'En Europe' : 'Ailleurs'), '', loin, loin.devise, 'eBay.' + loin.site + ' ↗') : ''].filter(Boolean).join('');
  const tuilesS = seal && loin ? tuiles + tuile(tr(EBAY_EU.has(m) ? 'En Europe' : 'Ailleurs'), '', loin, loin.devise, 'eBay.' + loin.site + ' ↗') : tuiles;
  const offre = tuilesS ? `<div class="fc-ebay-tuiles">${tuilesS}</div>` : '';
  // Les enchères qui finissent le plus tôt (3 au plus) : photo, titre, prix actuel et temps restant bien visible,
  // en rouge sous 6 h (demande de Jérémie, 05/12/2026), et le prix d'achat direct si l'annonce en a un.
  const ens = d.enchere && d.enchere.url ? (d.enchere.liste || [d.enchere]) : [];
  const ligneEnch = en => { const l = ebayLink(en.url); return `<a class="fc-ench-l" href="${esc(l.url)}" ${rel(l)} title="${esc(en.titre + avisT(en.vendeur))}">
      ${en.image ? `<img src="${esc(en.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="fc-ebay-noimg"></span>'}
      <span class="fc-ench-t"><span class="fc-ench-titre">${esc(en.titre)}</span><span class="small">${esc(F(en.encheres > 1 || (!en.encheres && UI !== 'fr') ? '{0} enchères' : '{0} enchère', en.encheres))}${en.vendeur ? ' · ' + esc(avis(en.vendeur)) : ''}</span></span>
      <span class="fc-ench-p"><b>${esc(moneyR(en.prix, en.devise))}</b><span class="fc-ebay-reste" data-fin="${esc(en.fin)}">${esc(ebayReste(en.fin))}</span>${en.direct ? `<span class="small">${esc(F('ou {0} direct', moneyR(en.direct, en.devise)))}</span>` : ''}</span></a>`; };
  const enchere = ens.length ? `<div class="fc-ench"><div class="between"><b>${esc(tr(ens.length > 1 ? 'Enchères' : 'Enchère'))}</b><span class="sub">${esc(tr('finissent bientôt'))}</span></div>${ens.map(ligneEnch).join('')}</div>` : '';
  box.innerHTML = `<div class="between"><b>${esc(tr('Sur eBay'))}</b><span class="sub">${d.total} ${esc(tr(d.total > 1 ? 'annonces' : 'annonce'))}</span></div>
    ${puces}${d.total || enchere ? offre + enchere + (window.CallItAnnonce && !seal ? CallItAnnonce.lignes(d.liste, cur, box.dataset.key, b.med) : '') : `<div class="sub">${esc(F('Aucune annonce en {0} pour l’instant.', nomL(ebayLang)))}</div>`}
    <div class="small">${esc(tr('Prix actuels, pas des ventes.'))}${ex ? ' ' + esc(linkTag(ex).replace(/^./, x => x.toUpperCase())) + '.' : ''}</div>`;
  box.hidden = false;
  ebayCompte();
  gradeesBloc(d);
}

// Temps restant d'une enchère, mis à jour en direct (demande de Jérémie, 05/12/2026) : à la seconde sous 1 h, en rouge sous 10 min
function ebayReste(t) {
  const s = Math.floor((Date.parse(t) - Date.now()) / 1000);
  if (!(s > 0)) return tr('terminée');
  const j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mn = Math.floor(s % 3600 / 60), sec = s % 60;
  return j ? F('{0} j {1} h', j, h) : h ? F('{0} h {1} min', h, String(mn).padStart(2, '0')) : F('{0} min {1} s', mn, String(sec).padStart(2, '0'));
}
let ebayTic = null;
function ebayCompte() {
  clearInterval(ebayTic);
  const maj = () => {
    const els = document.querySelectorAll('.fc-ebay-reste');
    if (!els.length) { clearInterval(ebayTic); return; }
    for (const el of els) { el.textContent = ebayReste(el.dataset.fin); el.classList.toggle('vite', Date.parse(el.dataset.fin) - Date.now() < 6 * 3600000); }
  };
  maj(); ebayTic = setInterval(maj, 1000);
}

/* Bloc « Gradées » sous « Sur eBay » (demande de Jérémie, 05/12/2026) : pour Black Label (Beckett 10), PSA 10, 9 et 8, l'annonce gradée la moins
   chère sur l'eBay du pays (note lue dans le titre par le serveur) et le nombre d'annonces. Prix demandés, pas des ventes.
   La population PSA n'est pas recopiée : leur contrat l'interdit sans accord écrit, d'où un simple lien vers PSA. */
function gradeesBloc(d) {
  const box = document.getElementById('fc-grad'); if (!box) return;
  // Cartes avec 1re édition : boutons Illimitée / 1re édition, les annonces des deux ne sont jamais mélangées (05/12/2026)
  const p1 = (d && d.psa1) || {}, aEd1 = box.dataset.ed1 === '1' && ['bl', 10, 9, 8].some(n => p1[n]);
  const ed1 = aEd1 && gradEd1;
  const p = (ed1 ? p1 : d && d.psa) || {}, notes = ['bl', 10, 9, 8].filter(n => p[n]); // bl : Black Label (Beckett 10)
  const puces = aEd1 ? `<div class="fc-ebay-langs">${[[0, tr('Illimitée')], [1, tr('1re édition')]].map(([v, t]) => `<button class="chip${!!v === ed1 ? ' on' : ''}" data-act="graded1" data-v="${v}" aria-pressed="${!!v === ed1}">${esc(t)}</button>`).join('')}</div>` : '';
  if (!notes.length && !aEd1) { box.hidden = true; return; }
  // Prix arrondis pour la clarté (demande de Jérémie, 12/12/2026) : à 10 € sous 1 000, à 100 € sous 10 000, puis au millier
  const mR = v => v > 0 && v < 1 ? money(v, d.devise) : moneyR(v == null ? v : v < 100 ? v : v < 1000 ? Math.round(v / 10) * 10 : v < 10000 ? Math.round(v / 100) * 100 : Math.round(v / 1000) * 1000, d.devise);
  const rel = l => `target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}"`;
  // Visage Marché (demande de Jérémie, 09/12/2026) : prix moyen DEMANDÉ par note et fourchette des annonces ; une seule échelle
  // de la cote non gradée jusqu'au Black Label (un point par note, échelle logarithmique) pour voir le saut de prix d'une note à
  // l'autre ; l'annonce la moins chère est signalée quand elle est à 15 % ou plus sous la moyenne de sa note. Jamais des ventes.
  const riche = notes.some(n => p[n].moy != null);
  const kc = riche && document.getElementById('fc-ebay'), cc = kc && BYKEY.get(kc.dataset.key), cote = cc ? price(cc) : null; // cote en euros
  const coteD = cote ? (d.devise === 'EUR' ? cote : rate(d.devise) ? cote * rate(d.devise) : null) : null; // dans la devise de l'eBay
  const nomN = n => n === 'bl' ? 'Black Label' : 'PSA ' + n, moyN = n => p[n].moy != null ? p[n].moy : p[n].min;
  const pts = riche ? [...(coteD ? [[tr('Cote'), coteD, 0]] : []), ...[8, 9, 10, 'bl'].filter(n => p[n]).map(n => [n === 'bl' ? 'BL' : String(n), moyN(n), 1])] : [];
  const lo = pts.length ? Math.log(Math.min(...pts.map(x => x[1]))) : 0, hi = pts.length ? Math.log(Math.max(...pts.map(x => x[1]))) : 1;
  // Prix au-dessus de chaque point (demande de Jérémie, 12/12/2026) ; points écartés d'au moins 25 % (ou à égale distance s'il y en a 5) pour que les prix ne se chevauchent pas
  const xs = pts.map(([, v]) => (Math.log(v) - lo) / (hi - lo || 1) * 100);
  const ecart = Math.min(25, 100 / Math.max(1, xs.length - 1)); for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + ecart);
  const fin = xs.length ? xs[xs.length - 1] : 100; if (fin > 100) for (let i = 0; i < xs.length; i++) xs[i] = xs[i] * 100 / fin;
  const echelle = pts.length > 1 && hi > lo ? `<div class="fc-grad-ech" aria-hidden="true"><span class="fc-grad-ech-l"></span>${pts.map(([t, v, g], i) =>
    `<span class="fc-grad-pt${g ? '' : ' brut'}" style="left:${Math.round(xs[i])}%"><span class="fc-grad-pv">${esc(mR(v))}</span><i></i><span>${esc(t)}</span></span>`).join('')}</div>` : '';
  const ligneRiche = n => { const o = p[n], l = ebayLink(o.url), moy = moyN(n), max = o.max != null ? o.max : o.min;
    const fois = cote && moy ? (enEur(moy, d.devise) || 0) / cote : null;
    const sous = o.n > 1 && moy > 0 ? Math.round((1 - o.min / moy) * 100) : 0;
    return `<a class="fc-grad-l fc-grad-r" href="${esc(l.url)}" ${rel(l)} title="${esc(F('Voir la moins chère : {0}', mR(o.min)))}">
      <span class="fc-grad-n"><b>${nomN(n)}</b><span class="small">${esc(F(o.n > 1 ? '{0} annonces' : '{0} annonce', o.n))}</span></span>
      <span class="fc-grad-p"><span><b>${esc(mR(moy))}</b>${fois && fois >= 1.5 ? ` <span class="fc-grad-x">×${esc((fois >= 10 ? Math.round(fois) : Math.round(fois * 10) / 10).toLocaleString(LOCALE))}</span>` : ''}</span><span class="small">${esc(o.n > 1 && max > o.min ? F('{0} à {1}', mR(o.min), mR(max)) : F('dès {0}', mR(o.min)))}</span></span>
      ${sous >= 15 ? `<span class="fc-grad-bas">${esc(F('Une annonce à {0}, {1} % sous la moyenne', mR(o.min), sous))} ↗</span>` : ''}</a>`; };
  const lignes = riche ? notes.map(ligneRiche).join('') : notes.map(n => { const o = p[n], l = ebayLink(o.url);
    return `<a class="fc-grad-l" href="${esc(l.url)}" ${rel(l)}><b>${n === 'bl' ? 'Black Label' : 'PSA ' + n}</b><span class="fc-grad-p"><span>${esc(F('dès {0}', mR(o.min)))}</span><span class="small">${esc(F(o.n > 1 ? '{0} annonces' : '{0} annonce', o.n))}</span></span></a>`; }).join('');
  const lk = notes.length ? ebayLink(p[notes[0]].url) : { partner: false };
  // Vraies ventes : lien vers les ventes terminées PSA sur eBay (demande de Jérémie, 12/12/2026) ; on ne les lit pas, on y renvoie
  const qv = (document.getElementById('fc-ebay') || {}).dataset; const venduL = notes.length && qv && qv.q ? ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(qv.q + ' PSA')}&LH_Sold=1&LH_Complete=1`) : null;
  // Boutons d'édition sur la ligne du titre, à la place de « Sur eBay » (callit design : pas de ligne en plus)
  box.innerHTML = `<div class="between"><b>${esc(tr('Gradées'))}</b>${puces || `<span class="sub">${esc(tr(riche ? 'Prix moyen demandé' : 'Sur eBay'))}</span>`}</div>
    ${echelle}${notes.length ? `<div class="fc-grad-t">${lignes}</div>` : `<div class="sub">${esc(tr('Aucune annonce PSA pour l’instant.'))}</div>`}
    <div class="fc-grad-pied"><span class="small">${esc(tr(riche ? 'Prix moyens demandés, pas des ventes.' : 'Prix actuels, pas des ventes.'))}${riche && cote ? ' ' + esc(tr('×10 = dix fois la cote.')) : ''}${lk.partner ? ' ' + esc(linkTag(lk).replace(/^./, x => x.toUpperCase())) + '.' : ''}</span><span class="fc-grad-liens">${venduL ? `<a class="fc-grad-psa" href="${esc(venduL.url)}" ${rel(venduL)}>${esc(tr('Ventes PSA sur eBay'))} ↗</a>` : ''}<a class="fc-grad-psa" href="https://www.psacard.com/pop" target="_blank" rel="noopener">${esc(tr('Population chez PSA'))} ↗</a></span></div>`;
  box.hidden = false;
}

/* Mes envies : le prix eBay le plus bas (non gradée) sous chaque carte, en vert s'il est sous le prix max choisi.
   12 cartes au plus par affichage, une à la fois (le serveur limite les demandes par minute). */
async function loadEbayEnvies() {
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay;
  const sealOf = x => x.key.startsWith('sealed:') && SEALED ? SEALED.byId.get(+x.key.slice(7)) : null;
  const items = wish.items.filter(x => BYKEY.get(x.key) || sealOf(x)).slice(0, 12), lues = [];
  for (const x of items) {
    const c = BYKEY.get(x.key), y = c ? null : sealOf(x), q = c ? ebayApiQuery(c) : sealQ(y), v = c && PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', k = q + '|' + m + (SPORT_ON ? '|s' : '') + (y ? '|scelle' : '') + '|';
    let d = EBAY_ANN.get(k);
    if (d === undefined) {
      try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q, m, sport: SPORT_ON ? '1' : '0', v, ...(y ? { scelle: '1' } : {}) })); d = r.ok ? await r.json() : null; } catch (e) { d = null; }
      if (d === null && !document.querySelector('.tile, .line')) return;
      EBAY_ANN.set(k, d);
    }
    if (location.hash.split('?')[0] !== '#/envies') return;
    if (c && d) lues.push([c, d]);
    const t = c ? document.querySelector(`.tile[href^="#/carte/${CSS.escape(encodeURIComponent(x.key))}"]`) : document.querySelector(`a.line[href="#/scelle/${y.id}"] .mid`);
    if (!t || !d || !d.exemple || t.querySelector('.wish-ebay')) continue;
    const pe = enEur(d.exemple.prix, d.devise), ok = x.max != null && pe != null && toUser(pe) <= wishMax(x);
    t.insertAdjacentHTML('beforeend', `<span class="wish-ebay${ok ? ' ok' : ''}">${esc(F('eBay dès {0}', moneyR(d.exemple.prix, d.devise)))}</span>`);
  }
  // « Chez un même vendeur » (lots-vendeurs.js) : les vendeurs qui ont plusieurs de ces cartes
  if (window.CallItLots) window.CallItLots.remplir(lues);
}

/* Historique : relevé quotidien (historique/NN.json, rempli chaque matin par GitHub) */
const HIST = new Map();
// Fichier d'historique d'une carte : historique/NN.json pour Pokémon, historique/<jeu>/NN.json pour les autres jeux
// (outils/releve_jeux.py, depuis le 01/12/2026). Il sert aussi de clé dans HIST.
const histCle = cm => (PKM ? '' : GAME + '/') + String(cm % 100).padStart(2, '0');
async function loadHist() {
  const box = document.getElementById('hist'); if (!box || !box.dataset.cm) return;
  const cm = +box.dataset.cm, n = histCle(cm);
  let h = HIST.get(n);
  if (!h) { try { const r = await fetch('historique/' + n + '.json', { cache: 'no-cache' }); h = r.ok ? await r.json() : null; } catch (e) { h = null; } if (h) HIST.set(n, h); }
  if (!document.body.contains(box)) return;
  const intro = 'CallIt! enregistre la cote Cardmarket de chaque carte tous les matins. La courbe s’allonge jour après jour, jusqu’à 3, 6 et 12 mois.';
  if (!h) { box.innerHTML = `<div class="sub" style="line-height:1.45">${intro}</div><div class="small">La courbe apparaîtra dans quelques jours.</div>${cmCurve(box)}`; return; }
  const start = new Date(h.start + 'T12:00:00'), arr = h.p[cm] || [];
  HPTS = { pts: arr.map((v, i) => v == null ? null : [new Date(start.getTime() + i * 864e5), v / 100]).filter(Boolean),
    since: start.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }), intro, box };
  drawHist();
}
let HPTS = null, histPeriod = 30, histClean = true, histVentes = true; // 1 mois par défaut : la même période que « Sur 30 jours » du bloc Prix
// Valeurs aberrantes : un point qui s'écarte de plus de 50 % de la médiane de ses 7 voisins (vente isolée, erreur de saisie)
function cleanSeries(pts) {
  if (pts.length < 5) return { pts, out: 0 };
  const keep = pts.filter((p, i) => { const w = pts.slice(Math.max(0, i - 3), i + 4).map(x => x[1]).sort((a, b) => a - b); const m = w[w.length >> 1]; return Math.abs(p[1] - m) <= 0.5 * m; });
  return { pts: keep, out: pts.length - keep.length };
}
/* Sources de la courbe. Aujourd'hui une seule (Cardmarket) ; une autre (eBay…) s'ajoutera ici avec ses propres repères,
   puis un choix de source au-dessus de la courbe. Repères : les moyennes de vente du guide du jour, placées 30 et 7 jours
   avant la date du guide, en attendant que nos relevés couvrent la période. */
const HIST_SOURCES = [{
  id: 'cm', nom: () => 'Cardmarket', // l'historique vient toujours du guide Cardmarket, même quand le prix affiché est TCGplayer (Yu-Gi-Oh!)
  reperes: c => {
    const m = PKM ? (quote(c) || {}).m : null, a30 = m ? m[4] : pf(c, 'avg30'), a7 = m ? m[3] : pf(c, 'avg7');
    const g = new Date((priceDate() || new Date().toISOString()).slice(0, 10) + 'T12:00:00');
    return [[30, a30, 'Moy. 30 j'], [7, a7, 'Moy. 7 j']].filter(x => x[1] > 0).map(([j, v, l]) => [new Date(g.getTime() - j * 864e5), v, `${tr(l)} ${SRC()}`, 'moy', tr(j === 30 ? 'prix moyen vendu, 30 j' : 'prix moyen vendu, 7 j')]);
  }
}];
// Série affichée : repères de la source (seulement avant notre premier relevé), puis nos relevés du matin
function histSerie(box, rel, src = HIST_SOURCES[0]) { return histSerieCarte(BYKEY.get(box.dataset.key), rel, src); }
function histSerieCarte(c, rel, src = HIST_SOURCES[0]) {
  const t0 = rel.length ? rel[0][0].getTime() : Infinity;
  const rep = c ? src.reperes(c).filter(p => p[0].getTime() < t0 - 36e5) : [];
  return { rep, pts: [...rep, ...rel] };
}
// Périodes de la courbe : disponible quand les données dépassent la période d'avant
const HIST_PER = [[7, '7 j'], [30, '1 mois'], [91, '3 mois'], [182, '6 mois'], [365, '1 an']];
const histAvail = pts => { const span = pts.length > 1 ? Math.round((pts[pts.length - 1][0] - pts[0][0]) / 864e5) : 0; return HIST_PER.filter(([n], i) => !i || span > HIST_PER[i - 1][0]).map(x => x[0]); };
// Courbe d'une période (Mode Live, fenêtre flottante) : la même que sur la fiche, sans valeurs aberrantes
function histPer(c, rel, days = 30) {
  const all = histSerieCarte(c, rel || []).pts; if (all.length < 2) return null;
  const av = histAvail(all); if (!av.includes(days)) days = av.filter(n => n <= days).pop() || av[0];
  const from = all[all.length - 1][0].getTime() - days * 864e5 - 36e5, pts = all.filter(p => p[0].getTime() >= from);
  const r = pts.filter(p => !p[3]), cl = r.length >= 5 ? cleanSeries(r).pts : r, out = [...pts.filter(p => p[3]), ...cl];
  if (out.length < 2) return null;
  // Variation : celle de la cote relevée dès qu'il y a deux relevés (les moyennes de vente ne sont pas la même mesure)
  // Variation de la courbe : la cote du jour contre le prix moyen vendu 30 j quand ce repère est visible (même chiffre que la fiche),
  // sinon contre le premier relevé ; jamais contre la moyenne 7 j (autre mesure : 388 € contre une cote de 200 € faisait −48 %)
  const r30 = out.find(p => p[3] && p[4] === tr('prix moyen vendu, 30 j')), base = r30 ? r30[1] : cl.length ? cl[0][1] : out[0][1];
  return { pts: out, pc: Math.round((out[out.length - 1][1] / base - 1) * 100), base, b30: !!r30, rel: cl.length, rep: out.length > cl.length, days, av };
}
function drawHist() {
  if (!HPTS || !document.body.contains(HPTS.box)) return;
  const { since, intro, box } = HPTS, src = HIST_SOURCES[0];
  const all = histSerie(box, HPTS.pts, src);
  if (all.pts.length < 2 || HPTS.pts.length < 2) { box.innerHTML = `<div class="sub" style="line-height:1.45">${intro}</div><div class="small">${F('Relevé commencé le {0} · {1} jour enregistré. La vraie courbe apparaît dès le deuxième jour.', since, HPTS.pts.length)}</div>${cmCurve(box)}`; return; }
  const lastT = all.pts[all.pts.length - 1][0].getTime();
  const periods = HIST_PER, av = histAvail(all.pts), avail = periods.filter(([n]) => av.includes(n));
  const per = av.includes(histPeriod) ? histPeriod : av.filter(n => n <= histPeriod).pop() || av[0];
  const from = lastT - per * 864e5 - 36e5;
  const rel = HPTS.pts.filter(p => p[0].getTime() >= from), rep = histVentes ? all.rep.filter(p => p[0].getTime() >= from) : [];
  const cl = histClean ? cleanSeries(rel) : { pts: rel, out: 0 };
  let pts = [...rep, ...(cl.pts.length >= 2 || rep.length ? cl.pts : rel)];
  if (pts.length < 2) pts = all.pts.slice(-2);
  // Fiche lisible (13/12/2026, « franchement on comprend rien ici ») : la courbe ne montre que la cote relevée chaque matin,
  // à sa propre échelle (valeurs écrites sur l'axe), sans moitié vide avant le premier relevé ni moyennes posées dessus.
  // Au-dessus : la cote du jour et sa variation depuis le début de la courbe (même mesure que la courbe).
  // Les moyennes de vente restent écrites sous la courbe (histCles), avec leur prix.
  const jr = cl.pts.length >= 2 ? cl.pts : rel.length >= 2 ? rel : HPTS.pts.slice(-2);
  const c = BYKEY.get(box.dataset.key), q = PKM && c ? quote(c) : null, a30 = q && q.m ? q.m[4] : 0;
  const v0 = jr[0][1], vn = jr[jr.length - 1][1], dv = vn - v0, dp = v0 ? Math.round(dv / v0 * 100) : 0;
  const sens = Math.abs(dv) < 0.005 ? '' : dv > 0 ? 'gain' : 'loss';
  // Écart arrondi à l'euro dès que la cote dépasse 10 € (comme les prix affichés) : « −1,38 € » entre « 31 € » et « 30 € » se lisait mal
  const cur = userCur(), rt = rate(cur), ad = Math.abs(dv) * (rt || 1), ecart = vn >= 10 && ad >= 1 ? money(Math.round(ad), rt ? cur : 'EUR', 0) : eur(Math.abs(dv));
  const dTxt = !sens ? tr('stable') : `${dv > 0 ? '+' : '−'}${ecart} (${dp > 0 ? '+' : dp < 0 ? '−' : ''}${Math.abs(dp)} %)`;
  const debut = jr[0][0].toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  let fx;
  const pied = document.getElementById('hist-notes'); // fiche carte : les explications sont rangées dans « Détail de la cote »
  // Changement de période : la courbe d'avant se transforme en la nouvelle, couleur comprise (mêmes transitions que les Indices)
  const prev = box.querySelector('.lc-axe'), chg = !!(prev && HPTS.per && HPTS.per !== per);
  if (chg) HPTS.morph = { ys: prev.dataset.ys.split(' ').map(Number), col: prev.dataset.col, t0: performance.now() };
  // L'écran peut se redessiner pendant la transformation : elle reprend là où elle en était
  const avant = HPTS.morph && performance.now() - HPTS.morph.t0 < 650 ? HPTS.morph : null, morph = !!avant;
  HPTS.per = per;
  const notes = `<p class="hist-note">${esc(F(PKM ? 'Cote relevée chaque matin depuis le {0}.' : 'Tendance {1} relevée chaque matin depuis le {0}.', since, src.nom()))} ${esc(tr('Touche la courbe pour voir le prix d’un jour.'))}${PKM && q ? ' ' + esc(tr('Dessous : prix moyens payés sur Cardmarket (toutes langues, tous états) ; en vert, celui qui sert à la cote.')) : ''}${PKM && a30 > 0 && per === 30 ? ' ' + esc(F('Le « % sur 30 jours » du haut compare la cote du jour au prix moyen vendu sur 30 jours ({0}).', eur(a30))) : ''}</p>
  ${PKM && (fx = coteFixe(q || {})) ? `<div class="small" style="line-height:1.45">${esc(fx)}</div>` : ''}`;
  box.innerHTML = `<div class="hp">${periods.map(([n, l]) => `<button class="chip${per === n ? ' on' : ''}" data-act="hp" data-v="${n}" ${avail.some(a => a[0] === n) ? '' : `disabled title="${tr('Pas encore assez de jours relevés')}"`}>${tr(l)}</button>`).join('')}</div>
  <div class="hh"><b class="num hh-v">${eur(vn)}</b><b class="num hh-d ${sens}">${sens ? (dv > 0 ? '▲ ' : '▼ ') : ''}${esc(dTxt)}</b><span class="sub">${esc(F('depuis le {0}', debut))}</span></div>
  ${lineChart(jr, tr('Historique de la cote'), { axe: true, anim: 'f' + box.dataset.key, morph })}
  ${histCles(pts, BYKEY.get(box.dataset.key))}
  ${rel.length >= 5 ? `<div class="hist-opts"><label class="sw"><input type="checkbox" data-act="hclean" ${histClean ? 'checked' : ''}><i></i>${tr('Masquer les pics')}${histClean && cl.out ? ` <span class="sub">(${cl.out})</span>` : ''}</label></div>` : ''}
${pied ? '' : notes}`;
  if (pied) pied.innerHTML = notes;
  if (avant) lcTransforme(box.querySelector('.lc-axe'), avant);
}
function lcTransforme(lc, de) {
  if (!lc || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const trait = lc.querySelector('.lc-trait'), aire = lc.querySelector('.lc-aire'), stops = lc.querySelectorAll('stop');
  const R = lc.dataset.ys.split(' ').map(Number), col = lc.dataset.col, dFin = trait.getAttribute('d');
  const pose = Y => { const d = Y.map((y, k) => `${k ? 'L' : 'M'}${(k * 1000 / 60).toFixed(1)} ${y.toFixed(2)}`).join(' '); trait.setAttribute('d', d); aire.setAttribute('d', d + ' L1000 100 L0 100 Z'); };
  lc.classList.add('lc-morph');
  trait.style.stroke = de.col; stops.forEach(st => { st.style.stopColor = de.col; }); pose(de.ys);
  void lc.offsetWidth; // couleur de départ posée, la transition CSS mène à la nouvelle
  trait.style.stroke = col; stops.forEach(st => { st.style.stopColor = col; });
  const t0 = de.t0 || performance.now(), D = 650, ease = t => 1 - Math.pow(1 - t, 3);
  const pas = now => {
    if (!lc.isConnected) return;
    const t = Math.min(1, (now - t0) / D), e = ease(t);
    if (t < 1) { pose(de.ys.map((y, k) => y + (R[k] - y) * e)); requestAnimationFrame(pas); }
    else { trait.setAttribute('d', dFin); aire.setAttribute('d', dFin.replace(/^M/, 'M') + ' L1000 100 L0 100 Z'); }
  };
  requestAnimationFrame(pas);
}

// Sous la courbe de la fiche : chaque repère avec son prix (moyennes de vente en gris, cote du jour en couleur)
function histCles(pts, c) {
  const last = pts[pts.length - 1], first = pts.find(p => !p[3]) || last, col = Math.abs(last[1] - first[1]) < 0.005 ? 'var(--muted)' : last[1] > first[1] ? 'var(--gain)' : 'var(--loss)';
  const cle = (ic, v, nom, st = '') => `<div class="lc-cle"><b class="num"${st}>${eur(v)}</b><span>${ic}${esc(nom)}</span></div>`;
  // Fiche, ventes affichées : les trois moyennes de vente du guide (30 j, 7 j, hier), celle retenue pour la cote en vert
  if (c && PKM && quote(c)) {
    const q = quote(c), [, , a1, a7, a30] = q.m;
    const v = [[a30, 'moy. 30 j'], [a7, 'moy. 7 j'], [a1, 'hier']].filter(x => x[0] > 0);
    // Hors français, « aujourd'hui » : « quotazione di oggi » s'écrivait par-dessus « ieri » sur téléphone (24/12/2026)
    return `<div class="lc-cles lc-ventes">${v.map(([x, l]) => cle('<i class="lc-k pt"></i>', x, tr(l)).replace('class="lc-cle"', x === q.v ? 'class="lc-cle on"' : 'class="lc-cle"')).join('')}${cle(`<i class="lc-k" style="border-color:${col}"></i>`, last[1], tr(UI === 'fr' ? 'cote du jour' : 'aujourd’hui'), ` style="color:${col}"`)}</div>`;
  }
  return `<div class="lc-cles">${pts.filter(p => p[3] === 'moy').map(p => cle('<i class="lc-k pt"></i>', p[1], p[4] || p[2])).join('')}${last[3] === 'moy' ? '' : cle(`<i class="lc-k" style="border-color:${col}"></i>`, last[1], tr(PKM ? 'cote du jour' : 'tendance du jour'), ` style="color:${col}"`)}</div>`;
}
function cmCurve(box) {
  const c = BYKEY.get(box.dataset.key); if (!c) return '';
  const now = Date.now(), pts = [[30, 'prix moyen vendu, 30 j', pf(c, 'avg30')], [7, 'prix moyen vendu, 7 j', pf(c, 'avg7')], [1, 'prix moyen vendu hier', pf(c, 'avg1')], [0, 'tendance Cardmarket', pf(c, 'trend')]]
    .filter(x => x[2] > (x[0] ? 0 : COTE.ARTEFACT)).map(x => [new Date(now - x[0] * 864e5), x[2], x[1], 'moy', tr(x[1])]);
  if (pts.length < 2) return '';
  return `<div class="small" style="margin-top:4px">${tr('En attendant, les mesures Cardmarket des 30 derniers jours :')}</div>${lineChart(pts, 'Mesures Cardmarket', { labels: true })}${histCles(pts)}`;
}
/* Courbe sobre : hauteur fixe, trait fin, axe qui part de 0, valeur au survol.
   Points : [date, valeur, libellé ?, 'moy' ?]. L'axe des dates suit le temps réel (un repère à 30 jours est loin à gauche).
   Les points 'moy' (moyennes de vente d'une source, pas un relevé du jour) sont reliés en pointillés. */
let LC_ID = 0;
// o.labels : les prix sont donnés sous la courbe (fiche carte) : pas de maximum écrit, moyennes de vente en gris et sans pointillés
// o.axe : échelle à la taille des prix (plus bas et plus haut écrits sur l'axe) au lieu de partir de 0 (fiche carte, 13/12/2026)
// o.anim : la courbe se trace de gauche à droite la première fois qu'elle s'affiche avec ces données (pas à chaque rafraîchissement)
const LC_VUES = new Set();
function lineChart(pts, label, o = {}) {
  const n = pts.length; if (o.axe) return lineChartAxe(pts, label, o);
  const vs = pts.map(x => x[1]), mx = Math.max(...vs) * 1.08 || 1;
  const ts = pts.map(x => x[0] instanceof Date ? x[0].getTime() : NaN), t0 = ts[0], tn = ts[n - 1], timed = n > 1 && ts.every(t => !isNaN(t)) && tn > t0;
  // Fiche carte, tant que nos relevés sont courts : axe coupé en deux (28/11/2026, « le bout de courbe est un peu naze »).
  // À gauche (0 à 40 %) les moyennes Cardmarket, à droite (50 à 100 %) nos relevés, chacun à sa propre échelle de temps.
  const km = pts.reduce((m, x, i) => (x[3] === 'moy' ? i : m), -1), brk = !!o.labels && km >= 0 && km < n - 1 && timed;
  const part = (i, a, b, lo, hi) => (b === a ? hi : lo + (ts[i] - ts[a]) / (ts[b] - ts[a]) * (hi - lo));
  const X = i => brk ? (i <= km ? part(i, 0, km, 0, km ? 40 : 0) : n - 1 === km + 1 ? 100 : part(i, km + 1, n - 1, 50, 100))
    : n === 1 ? 50 : timed ? (ts[i] - t0) / (tn - t0) * 100 : i / (n - 1) * 100, Y = v => 100 - v / mx * 100;
  const P = i => `${(X(i) * 10).toFixed(1)} ${Y(vs[i]).toFixed(2)}`;
  // Les moyennes de vente (pointillés) et la cote relevée (trait plein) ne sont pas les mêmes mesures : elles ne sont plus reliées
  // entre elles (28/11/2026 : une moyenne 7 j à 388 € reliée à une cote à 200 € dessinait une chute qui n'a pas eu lieu).
  const k = pts.reduce((m, x, i) => (x[3] === 'moy' ? i : m), -1), cut = k < 0 ? 0 : k + 1;
  const sep = k >= 0 && cut < n; // des moyennes, puis au moins un relevé
  const solid = cut < n ? pts.slice(cut).map((x, j) => `${j ? 'L' : 'M'}${P(cut + j)}`).join(' ') : '';
  const dashed = k >= 1 && !o.labels ? pts.slice(0, k + 1).map((x, i) => `${i ? 'L' : 'M'}${P(i)}`).join(' ') : '';
  const a = sep ? cut : 0, d = pts.slice(a).map((x, i) => `${i ? 'L' : 'M'}${P(a + i)}`).join(' ');
  const up = vs[n - 1] >= vs[a], col = up ? 'var(--gain)' : 'var(--loss)';
  const fd = x => x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const data = esc(JSON.stringify(pts.map((x, i) => [x[2] || fd(x[0]), eur(x[1]), X(i), Y(x[1])])));
  // Dates sous la courbe : à leur place dans le temps, sans se chevaucher
  let ticks = brk ? [[0, fd(pts[0][0])], [X(km + 1), fd(pts[km + 1][0])], [100, fd(pts[n - 1][0])]] : pts.some(x => x[2] && x[3] !== 'moy') ? pts.map((x, i) => [X(i), x[2]]) : [[0, fd(pts[0][0])], ...(k >= 0 && cut < n - 1 ? [[X(cut), fd(pts[cut][0])]] : []), [100, fd(pts[n - 1][0])]];
  ticks = ticks.filter((t, i) => i === ticks.length - 1 ? true : ticks[ticks.length - 1][0] - t[0] >= 16).filter((t, i, a) => !i || t[0] - a[i - 1][0] >= 16 || i === a.length - 1);
  const tick = ([x, l], i, a) => `<span style="left:${x.toFixed(1)}%;transform:translateX(${i === 0 && x < 8 ? '0' : i === a.length - 1 && x > 92 ? '-100%' : '-50%'})">${esc(String(l))}</span>`;
  return `<div class="lc${o.labels ? ' lc-labs' : ''}${lcAnim(pts, label, o)}" data-pts="${data}" role="img" aria-label="${esc(label)}">
    ${o.labels ? '' : `<div class="lc-max" style="top:calc(${Y(mx / 1.08).toFixed(2)}% - 16px)">${eur(mx / 1.08)}</div>`}<div class="lc-zero">0</div>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="1000" y1="${Y(mx / 1.08).toFixed(2)}" y2="${Y(mx / 1.08).toFixed(2)}" class="lc-grid"/><line x1="0" x2="1000" y1="100" y2="100" class="lc-base"/>
      ${o.labels ? `<defs><linearGradient id="lcg${++LC_ID}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>` : ''}<path d="${d} L${(X(n - 1) * 10).toFixed(1)} 100 L${(X(a) * 10).toFixed(1)} 100 Z" fill="${o.labels ? `url(#lcg${LC_ID})` : col}" opacity="${o.labels ? 1 : .08}"/>${brk ? `<line x1="450" x2="450" y1="0" y2="100" class="lc-brk"/>` : ''}${dashed ? `<path d="${dashed}" fill="none" stroke="${col}" stroke-width="1.75" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>` : ''}<path d="${solid}" fill="none" stroke="${col}" stroke-width="${o.labels ? 2.5 : 1.75}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
    ${pts.map((x, i) => x[3] === 'moy' ? `<span class="lc-dot lc-moy" style="left:${X(i)}%;top:${Y(vs[i])}%;border-color:${o.labels ? 'var(--muted)' : col}"></span>` : '').join('')}
    ${o.labels && n - a <= 32 ? pts.slice(a, n - 1).map((x, j) => `<span class="lc-dot lc-jour" style="left:${X(a + j)}%;top:${Y(vs[a + j])}%;background:${col}"></span>`).join('') : ''}
    <span class="lc-dot" style="left:${X(n - 1)}%;top:${Y(vs[n - 1])}%;background:${col}"></span>
    <span class="lc-cur" hidden></span><span class="lc-tip" hidden></span>
  </div><div class="lc-x">${ticks.map(tick).join('')}</div>`;
}
const lcAnim = (pts, label, o) => {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  const k = o.anim || label + '|' + pts.length + '|' + pts[0][1] + '|' + pts[pts.length - 1][1]; // fiche : une seule fois par carte
  if (LC_VUES.has(k)) return ''; LC_VUES.add(k); return ' lc-anim';
};
function lineChartAxe(pts, label, o) {
  // Tout est calculé dans la monnaie affichée : graduations rondes en livres ou en francs aussi (« £1,883 » avant le 24/12/2026)
  const cur = userCur(), rt = rate(cur), n = pts.length, vs = pts.map(x => x[1] * (rt || 1)), lo = Math.min(...vs), hi = Math.max(...vs);
  // Échelle (13/12/2026, « c'est lisible une échelle de 30 à 31 ? ») : au moins 20 % du prix de haut en bas (40 % : « trop large »), pour qu'une baisse
  // de 1 € sur 30 € reste un petit mouvement, et des graduations rondes (25 €, 30 €, 35 €) au lieu du plus haut et du plus bas.
  const cen = (hi + lo) / 2, span = Math.max((hi - lo) * 1.6, cen * 0.2, 0.04);
  const raw = span / 2, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw * 0.999);
  let y0 = Math.floor((cen - span / 2) / step) * step, y1 = Math.ceil((cen + span / 2) / step) * step;
  if (y0 < 0) { y1 -= y0; y0 = 0; }
  const ts = pts.map(x => x[0].getTime()), t0 = ts[0], tn = ts[n - 1];
  const X = i => (tn === t0 ? i / Math.max(1, n - 1) : (ts[i] - t0) / (tn - t0)) * 100, Y = v => (1 - (v - y0) / (y1 - y0)) * 100;
  const d = pts.map((x, i) => `${i ? 'L' : 'M'}${(X(i) * 10).toFixed(1)} ${Y(vs[i]).toFixed(2)}`).join(' ');
  const dv = vs[n - 1] - vs[0], col = Math.abs(dv) < 0.005 ? 'var(--muted)' : dv > 0 ? 'var(--gain)' : 'var(--loss)';
  const fd = x => x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const data = esc(JSON.stringify(pts.map((x, i) => [fd(x[0]), eur(x[1]), X(i), Y(vs[i])])));
  const g = 'lcg' + (++LC_ID);
  // 61 hauteurs régulières de gauche à droite : la courbe suivante part de celle-ci (changement de période, comme sur Indices)
  const ys = []; for (let k = 0, j = 0; k <= 60; k++) { const x = k * 100 / 60; while (j < n - 2 && X(j + 1) < x) j++; const a = X(j), b = X(Math.min(j + 1, n - 1)), u = b === a ? 0 : Math.min(1, Math.max(0, (x - a) / (b - a))); ys.push(+(Y(vs[j]) + (Y(vs[Math.min(j + 1, n - 1)]) - Y(vs[j])) * u).toFixed(2)); }
  const axe = []; for (let v = y1; v >= y0 - step / 2; v -= step) axe.push(+v.toFixed(6));
  const grad = v => money(v, rt ? cur : 'EUR', step >= 1 ? 0 : 2);
  // Place des prix à gauche : « 2 250 € » passait sous la courbe (24/12/2026)
  const place = Math.ceil(Math.max(...axe.map(v => [...grad(v)].reduce((w, ch) => w + (/\d/.test(ch) ? 7.7 : /[\s.,'’]/.test(ch) ? 3.5 : 8.5), 8)))), marge = place > 44 ? ` style="--lc-g:${place}px"` : '';
  // Dates : début, fin, et le milieu quand il y a la place
  const mid = n > 6 ? Math.round((n - 1) / 2) : -1;
  const ticks = [[0, fd(pts[0][0]), '0'], ...(mid > 0 ? [[X(mid), fd(pts[mid][0]), '-50%']] : []), [100, fd(pts[n - 1][0]), '-100%']];
  return `<div class="lc lc-axe${o.morph ? '' : lcAnim(pts, label, o)}" data-pts="${data}" data-ys="${ys.join(' ')}" data-col="${col}" role="img" aria-label="${esc(label)}"${marge}>
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${col}" stop-opacity=".24"/><stop offset="1" style="stop-color:${col}" stop-opacity="0"/></linearGradient></defs>
      ${axe.map(v => `<line x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" class="lc-grid"/>`).join('')}<line x1="0" x2="1000" y1="100" y2="100" class="lc-base"/>
      <path class="lc-aire" d="${d} L1000 100 L0 100 Z" fill="url(#${g})"/><path class="lc-trait" d="${d}" fill="none" style="stroke:${col}" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>
    ${axe.map(v => `<span class="lc-yv" style="top:${Y(v).toFixed(2)}%">${grad(v)}</span>`).join('')}
    ${n <= 40 ? pts.slice(0, -1).map((x, i) => `<span class="lc-dot lc-jour" style="left:${X(i)}%;top:${Y(vs[i])}%;background:${col}"></span>`).join('') : ''}
    <span class="lc-dot lc-fin" style="left:100%;top:${Y(vs[n - 1])}%;background:${col}"></span>
    <span class="lc-cur" hidden></span><span class="lc-tip" hidden></span>
  </div><div class="lc-x"${marge}>${ticks.map(([x, l, t]) => `<span style="left:${x.toFixed(1)}%;transform:translateX(${t})">${esc(l)}</span>`).join('')}</div>`;
}
// Survol à la souris, et toucher sur téléphone (le doigt posé ou glissé sur la courbe montre le prix du jour)
const lcPoint = e => {
  const lc = e.target.closest && e.target.closest('.lc'); document.querySelectorAll('.lc-tip:not([hidden]),.lc-cur:not([hidden])').forEach(el => { if (!lc || !lc.contains(el)) el.hidden = true; });
  if (!lc) return;
  const pts = JSON.parse(lc.dataset.pts), r = lc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100;
  let best = pts[0]; for (const p of pts) if (Math.abs(p[2] - x) < Math.abs(best[2] - x)) best = p;
  const tip = lc.querySelector('.lc-tip'), cur = lc.querySelector('.lc-cur');
  tip.hidden = cur.hidden = false; tip.textContent = best[0] + ' · ' + best[1];
  cur.style.left = best[2] + '%'; cur.style.top = best[3] + '%';
  tip.style.left = Math.min(Math.max(best[2], 15), 85) + '%';
};
document.addEventListener('pointermove', lcPoint);
document.addEventListener('pointerdown', lcPoint);

/* ---------- Rang dans le set, voisines, phrase-résumé, « À savoir » ---------- */
const numKey = c => { const m = String(c.num).match(/^(\D*)(\d+)(.*)$/); return m ? [m[1], +m[2], m[3]] : [String(c.num), 0, '']; };
const cmpNum = (a, b) => { const x = numKey(a), y = numKey(b); return x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]); };
let SETC = new Map();
function setCards(c) {
  let v = SETC.get(c.s); if (v) return v;
  const all = CARDS.filter(x => x.s === c.s).sort(cmpNum);
  const priced = all.filter(x => price(x) > 0).sort((a, b) => price(b) - price(a));
  const mid = priced.length ? price(priced[Math.floor(priced.length / 2)]) : null;
  v = { all, priced, median: mid }; SETC.set(c.s, v); return v;
}
function setRank(c) {
  const sc = setCards(c), pr = price(c); if (!(pr > 0)) return null;
  return { rank: sc.priced.indexOf(c) + 1, of: sc.priced.length, median: sc.median, ratio: sc.median ? pr / sc.median : null };
}
function summary(c) {
  const pr = price(c);
  if (!(pr > 0) && c.cml) return `<p class="summary">Pas de prix pour cette impression. La version la moins chère de cette carte (toutes impressions) est à <b>${eur(c.cml)}</b> sur Cardmarket.</p>`;
  if (!(pr > 0)) return `<p class="summary">Pas encore de cote pour cette carte${c.set.reg === 'ja' ? ' : les cartes asiatiques sont peu vendues en Europe' : ''}.</p>`;
  // Pokémon : l'évolution compare les ventes des 7 derniers jours à celles des 30 derniers, et ne se dit que si la cote est assez sûre
  const q = PKM ? quote(c) : null, a30 = pf(c, 'avg30'), d = q ? (q.v >= 1 && q.conf > 0 ? q.d : null) : (a30 ? (pr - a30) / a30 : null), r = setRank(c);
  let t = q && q.src === 'bas' ? F('Pas de vente récente : l’offre la moins chère est à {0}', `<b>${eurC(pr)}</b>`) : F('Vaut environ {0} aujourd’hui', `<b>${eurC(pr)}</b>`);
  const pc = `<span class="${d >= 0 ? 'gain' : 'loss'}">${Math.abs(Math.round(d * 100))} %</span>`;
  const dc = q && q.v >= 1 && q.conf > 0 ? q.dc : null, pcc = dc == null ? '' : `<span class="${dc >= 0 ? 'gain' : 'loss'}">${Math.abs(Math.round(dc * 100))} %</span>`;
  if (q && d >= 0.03 && !coteSuit7j(q)) { t += '. ' + F('Les ventes des 7 derniers jours sont {0} plus hautes : hausse à confirmer', pc); if (dc != null && Math.abs(dc) >= 0.03) t += F(', la cote est {0} sur 30 jours', `${dc >= 0 ? '+' : '−'}${pcc}`); } // la cote ne suit pas une hausse tant qu'elle n'est pas installée
  else if (q) { if (dc != null && Math.abs(dc) >= 0.03) t += F(dc >= 0 ? ', en hausse de {0} sur 30 jours' : ', en baisse de {0} sur 30 jours', pcc); else if (dc != null) t += F(', stable sur 30 jours'); }
  else if (d != null && Math.abs(d) >= 0.03) t += F(d >= 0 ? ', en hausse de {0} sur 30 jours' : ', en baisse de {0} sur 30 jours', pc);
  else if (d != null) t += F(', stable sur 30 jours');
  t += '.';
  if (r && r.of >= 5) {
    const b0 = r.rank <= 3 ? '<b>' : '', b1 = r.rank <= 3 ? '</b>' : '';
    t += ' ' + F(r.rank === 1 ? 'C’est {0}la plus chère{1} de {2} (sur {3} cartes cotées)' : 'C’est {0}la {4}e plus chère{1} de {2} (sur {3} cartes cotées)', b0, b1, esc(setName(c.set)), r.of, r.rank);
    if (r.ratio && r.ratio >= 2) t += F(', {0} fois la cote médiane du set', r.ratio >= 10 ? Math.round(r.ratio) : r.ratio.toLocaleString(LOCALE, { maximumFractionDigits: 1 }));
    t += '.';
  }
  return `<p class="summary">${t}</p>`;
}
// Le numéro passe par F() (24/12/2026) : « Précédente · n° TG12 » ou « n° OP01-001 » restait en français dans les autres langues,
// la traduction à l'affichage ne reconnaissait que les numéros faits de chiffres
function neighbours(c) {
  const all = setCards(c).all, i = all.indexOf(c), prev = all[i - 1], next = all[i + 1];
  if (!prev && !next) return '';
  const b = (x, dir) => x ? `<a class="nb ${dir}" href="#/carte/${encodeURIComponent(x.key)}">${dir === 'prev' ? icon('back', 16) : ''}<span><span class="small">${x.nn ? F(dir === 'prev' ? 'Précédente' : 'Suivante') : F(dir === 'prev' ? 'Précédente · n° {0}' : 'Suivante · n° {0}', `<span class="nb-n">${esc(x.np || x.num)}</span>`)}</span><b>${esc(cardName(x))}</b></span>${dir === 'next' ? `<span style="transform:scaleX(-1);display:flex">${icon('back', 16)}</span>` : ''}</a>` : '<span></span>';
  return `<div class="pad nbs">${b(prev, 'prev')}${b(next, 'next')}</div>`;
}
const RAR_INFO = {
  'Common': 'Carte commune, repérable au rond noir en bas de la carte.',
  'Uncommon': 'Carte peu commune, repérable au losange noir en bas de la carte.',
  'Rare': 'Carte rare, repérable à l’étoile noire en bas de la carte.',
  'Holo Rare': 'Rare holo : seule l’illustration brille (effet holographique), le reste de la carte est normal.',
  'Rare Holo': 'Rare holo : seule l’illustration brille (effet holographique), le reste de la carte est normal.',
  'Double rare': 'Double rare : une carte ex à l’illustration classique, avec deux étoiles noires. Facile à trouver dans les boosters.',
  'Ultra Rare': 'Ultra rare : une des raretés hautes du set, en général une carte pleine illustration à la surface texturée.',
  'Illustration rare': 'Illustration rare (AR) : le dessin occupe toute la carte, sans cadre, et montre souvent le Pokémon dans son milieu. Rareté créée avec Écarlate et Violet (2023).',
  'Special illustration rare': 'Illustration spéciale rare (SIR) : la version la plus travaillée d’une carte ex ou Dresseur, avec une scène pleine carte et une surface en relief. C’est la rareté la plus recherchée des sets récents.',
  'Hyper rare': 'Hyper rare : la version dorée de la carte, la plus difficile à tirer du set.',
  'Mega Hyper Rare': 'Méga hyper rare : la rareté la plus haute des sets Méga Évolution.',
  'Secret Rare': 'Rare secrète : son numéro dépasse le nombre officiel de cartes du set (par exemple 105/102).',
  'Shiny rare': 'Rare chromatique : le Pokémon a ses couleurs « shiny », plus rares que ses couleurs habituelles.',
  'Shiny Ultra Rare': 'Ultra rare chromatique : une carte pleine illustration d’un Pokémon aux couleurs « shiny ».',
  'Character Rare': 'Character rare : le Pokémon est mis en scène avec son Dresseur ou dans un décor, en pleine carte.',
  'Character Super Rare': 'Character super rare : une carte V ou VMAX mise en scène avec son Dresseur, en pleine carte.',
  'Radiant Rare': 'Radieuse : un Pokémon chromatique au dessin stylisé, une seule carte Radieuse autorisée par deck.',
  'Amazing Rare': 'Magnifique rare : le Pokémon sort d’un fond arc-en-ciel scintillant.',
  'Promo': 'Carte promo : distribuée hors des boosters (coffrets, événements, magazines).',
  'Classic Collection': 'Classic Collection : réédition d’une carte célèbre pour les 25 ans de Pokémon (Célébrations, 2021).',
  'ACE SPEC Rare': 'ACE SPEC : une carte Dresseur très puissante, limitée à un exemplaire par deck.'
};
/* Erreurs d'impression et variantes connues (Pokémon, de 1999 à aujourd'hui), lues sur Bulbapedia et Poképédia : data/erreurs.json,
   construit par outils/erreurs_vintage.py, chargé à la première fiche ou au premier scan. Les textes sont en français :
   le bloc ne s'affiche que si l'appli est en français. */
let ERREURS = null, erreursLoading = null;
const loadErreurs = () => erreursLoading || (erreursLoading = fetch('data/erreurs.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => (ERREURS = d || { e: [], cartes: {} })));
const ERR_JEU = () => PKM || GAME === 'ygo' || GAME === 'op' || GAME === 'mtg'; // jeux qui ont une liste d'erreurs (data/erreurs.json)
const ERR_SOURCES = { pkm: 'Bulbapedia et Poképédia', ygo: 'Yugipedia', op: 'le site officiel du jeu One Piece et ses communiqués', mtg: 'MTG Wiki' };
const ERR_SORTE = {
  corrigee: ['Erreur corrigée', 'existe avec et sans l’erreur, la version rare est recherchée'],
  non_corrigee: ['Erreur jamais corrigée', 'tous les exemplaires de ce tirage l’ont, sans valeur en plus'],
  encre: ['Défaut d’encre connu', 'seulement quelques exemplaires, à vérifier à l’endroit exact'],
  variante: ['Variante', 'version voulue, souvent prise pour une erreur'],
  texte_fr: ['Faute de la version française', 'toutes les cartes françaises l’ont, sans valeur en plus'],
  errata: ['Errata', 'la règle de la carte a été changée après sa sortie, la carte imprimée reste la même, sans valeur en plus']
};
function knownErrors(c) {
  if (!ERR_JEU() || UI !== 'fr') return '';
  if (!ERREURS) {
    loadErreurs().then(() => { const el = document.querySelector(`[data-errs="${CSS.escape(c.key)}"]`); if (el) el.outerHTML = knownErrors(c); });
    return `<div data-errs="${esc(c.key)}"></div>`;
  }
  const list = (ERREURS.cartes[c.key] || []).map(i => ERREURS.e[i]).filter(Boolean);
  if (!list.length) return '';
  const lang = { FR: 'Version française', DE: 'Version allemande', JP: 'Version japonaise', EN: 'Version anglaise', toutes: 'Toutes les langues' };
  return `<div class="sect"><h2 class="h2">Erreurs et variantes connues</h2></div><div class="pad"><div class="panel"><ul class="asavoir">${list.map(([t, ti, l, d]) => { const so = ERR_SORTE[t] || [t, '']; return `<li><b>${esc(so[0])}</b> · ${esc(lang[l] || l)}${/^toutes/.test(ti) ? '' : ' · ' + esc(ti)}<br>${esc(d)}<br><span class="small">${esc(so[1][0].toUpperCase() + so[1].slice(1))}.</span></li>`; }).join('')}</ul>
  <div class="small">Sources : ${ERR_SOURCES[GAME] || ERR_SOURCES.pkm}. Une tache ou une faute absente de cette liste n’est pas une erreur rare : c’est un défaut, qui fait baisser la note.</div></div></div>`;
}
/* Points à vérifier au scan (contrefaçon possible). Seulement quand le NOM de la carte et un numéro complet (« 58/102 ») sont
   lus tous les deux, et qu'aucune vraie carte de ce nom ne porte ce numéro avec ce total. Jamais « fausse carte » : le numéro
   a pu être mal lu, on demande de le vérifier sur la carte. */
const scanPlain = x => norm(x).replace(/[^a-z0-9'-]+/g, ' ').trim();
function scanCheck(text, nums, c) {
  if (!PKM || !c || !text || !nums || !nums.length) return '';
  const pairs = nums.filter(([a, b]) => /^\d+$/.test(a) && /^\d+$/.test(b));
  if (!pairs.length) return '';
  const t = ' ' + scanPlain(text) + ' ';
  const nm = Object.values(c.n).map(scanPlain).find(n => n.length >= 4 && t.includes(' ' + n + ' '));
  if (!nm) return '';
  const same = CARDS.filter(x => Object.values(x.n).some(n => scanPlain(n) === nm));
  const cnt = x => totN(x);
  if (pairs.some(([a, b]) => same.some(x => x.numN === a && cnt(x) === b))) return ''; // une vraie carte a ce nom, ce numéro et ce total
  const name = cardName(c);
  const known = pairs.find(([a]) => same.some(x => x.numN === a));
  const why = known
    ? F('Le total « /{1} » ne correspond à aucun set où {2} porte le n° {0}.', known[0], known[1], esc(name))
    : F('Aucune carte {0} ne porte le n° {1}/{2}.', esc(name), pairs[0][0], pairs[0][1]);
  return `<div class="small lv-bel scan-warn"><span class="pastille">${tr('Point à vérifier')}</span> ${why} ${tr('Si c’est bien le numéro imprimé, vérifie l’authenticité dans la fiche.')}</div>`;
}
// Une ligne pour le scan : une version de la carte peut valoir plus (erreur corrigée, variante, défaut d'encre connu),
// ou l'erreur est sur toutes les cartes et ne change rien au prix
function errBrief(c) {
  if (!ERR_JEU() || UI !== 'fr' || !c) return '';
  if (!ERREURS) {
    loadErreurs().then(() => document.querySelectorAll('[data-errb]').forEach(el => { const x = BYKEY.get(el.dataset.errb); el.outerHTML = x ? errBrief(x) : ''; }));
    return `<span data-errb="${esc(c.key)}"></span>`;
  }
  const list = (ERREURS.cartes[c.key] || []).map(i => ERREURS.e[i]).filter(x => x && x[0] !== 'errata');
  if (!list.length) return '';
  const plus = list.filter(x => x[0] === 'corrigee' || x[0] === 'variante' || x[0] === 'encre');
  const autres = n => n > 2 ? ' ' + F('(et {0} autres, voir la fiche)', n - 1) : n === 2 ? ' ' + tr('(et 1 autre, voir la fiche)') : '';
  if (!plus.length) return `<div class="small lv-bel lv-err"><b>Erreur connue, sans effet sur le prix</b> : ${esc(list[0][3])}${autres(list.length)} Toutes les cartes de ce tirage l’ont.</div>`;
  // Version courte (05/12/2026, demande de Jérémie : trop long, Oui / Non pas beaux) : le nom de l'erreur, « peut valoir plus »,
  // le détail replié derrière « C'est quoi ? », puis la question avec un choix Oui | Non en un seul bouton à deux cases
  const m = /^«\s*([^»]+?)\s*»\s*:?\s*(.*)$/.exec(plus[0][3]);
  const nom = m ? m[1] : '', det = (m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : plus[0][3]) + (/^toutes/.test(plus[0][1]) ? '' : ' (' + plus[0][1] + ')');
  return `<div class="small lv-bel lv-err lv-err2" data-errq="${esc(c.key)}"><details><summary><b>${nom ? esc(F('Erreur « {0} »', nom)) : tr('Erreur connue')}</b> · ${tr('peut valoir plus')} <span class="err-info" role="button" aria-label="${esc(tr('C’est quoi ?'))}" title="${esc(tr('C’est quoi ?'))}">?</span></summary><div class="err-det">${esc(det)}${autres(plus.length)}</div></details>${errAnswer(c)}</div>`;
}
/* « Ta carte l'a ? » : c'est la personne qui regarde et répond (pas de devinette sur photo). Oui → les ventes eBay de cette
   version (lien partenaire signalé) ; non → la cote affichée vaut pour sa carte. Réponse gardée le temps de la visite. */
const ERR_REP = new Map();
function errAnswer(c) {
  const r = ERR_REP.get(c.key);
  if (r === 'non') return '<span class="err-rep">' + tr('Version normale : la cote vaut pour la carte.') + '</span>';
  if (r === 'oui') {
    const q = `${cardName(c, 'fr')} ${numLabel(c)} (erreur,error,misprint,variante,variant)`;
    const l = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`);
    return `<span class="err-rep">${tr('Compare avec les photos des ventes.')}</span>
<span class="err-row"><a class="btn small" href="${esc(l.url)}" target="_blank" rel="noopener sponsored">Ventes sur eBay</a><span class="small">${esc(linkTag(l))}</span></span>`;
  }
  return `<span class="err-row"><span class="err-q">${tr('Sur la carte ?')}</span><span class="err-seg" role="group"><button type="button" data-err-rep="oui">${tr('Oui')}</button><button type="button" data-err-rep="non">${tr('Non')}</button></span></span>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-err-rep]'); if (!b) return;
  const box = b.closest('[data-errq]'); const c = box && BYKEY.get(box.dataset.errq); if (!c) return;
  e.preventDefault(); e.stopPropagation();
  ERR_REP.set(c.key, b.dataset.errRep);
  box.outerHTML = errBrief(c);
});
function aSavoir(c) {
  const items = [];
  const r = rar(c); if (RAR_INFO[r]) items.push(RAR_INFO[r]);
  if (isVintage(c)) items.push('Carte de l’époque Wizards of the Coast (1999 à 2003), les premières années du jeu en Occident. L’état compte énormément : les bords blanchis font vite baisser le prix.');
  if (c.f & 2) items.push('Existe aussi en 1re édition, avec le tampon « Edition 1 » à gauche sous l’illustration. Ces exemplaires sont nettement plus recherchés.');
  if (c.set.reg === 'ja') items.push('Version asiatique : souvent sortie avant la version anglaise, avec une impression et des couleurs légèrement différentes.');
  if (c.i != null) { const n = (artistIndex().list.find(a => a.idx.has(c.i)) || {}).n; if (n > 1) items.push(F('{0} a signé {1} cartes dans CallIt!.', esc(ill(c)), n) + ` <a href="${artistHref(ill(c))}">${F('Voir son style')}</a>.`); }
  if (c.set.date) items.push(c.set.count ? F('Sortie le {0} dans {1}, un set de {2} cartes officielles.', fdate(c.set.date), esc(setName(c.set)), c.set.count) : F('Sortie le {0} dans {1}.', fdate(c.set.date), esc(setName(c.set))));
  if (c.langs.length > 1) items.push(F('Imprimée en {0} langues : {1}.', c.langs.length, esc(I18N ? andList(langList(c.langs).map(x => tr(x[0].toUpperCase() + x.slice(1)))) : joinFr(langList(c.langs)))));
  if (!items.length) return '';
  return `<div class="sect"><h2 class="h2">À savoir</h2></div><div class="pad"><div class="panel"><ul class="asavoir">${items.map(t => `<li>${t}</li>`).join('')}</ul></div></div>`;
}

/* ---------- Indices de prix (Cardmarket) : valeur cumulée et variation sur 30 jours ---------- */
// Ce qu'une carte apporte à un indice : [sa cote, ses ventes sur 7 jours, ses ventes sur 30 jours, compte ou non dans la variation],
// ou null si elle n'a pas les deux moyennes. Pokémon : la cote CallIt!, comme partout ; une carte dont les ventes de la semaine
// vont du simple au double par rapport au mois (vente isolée, autre état) ne compte pas dans la variation, un lien en double non plus.
// Autres jeux : la tendance comparée à la moyenne sur 30 jours.
function idxM(c) {
  if (c._ix !== undefined) return c._ix;
  let m = null;
  if (PKM) { const q = quote(c); if (q && q.src === 'moy' && q.m[3] > 0 && q.m[4] > 0) m = [q.v, q.m[3], q.m[4], !q.dup && Math.max(q.m[3], q.m[4]) / Math.min(q.m[3], q.m[4]) < COTE.ECART]; }
  else { const t = pf(c, 'trend'), a = pf(c, 'avg30'); if (t > 0 && a > 0) m = [t, t, a, true]; }
  return (c._ix = m);
}
// Évolution d'une carte dans la liste d'un indice : la même que sur sa fiche (rien si la confiance est faible)
const idxCardCh = c => { const m = idxM(c); if (!PKM) return m[1] / m[2] - 1; const q = quote(c); return q.conf > 0 ? q.dc : null; };
// Un lien Cardmarket partagé par plusieurs cartes ne compte qu'une fois
const idxUniq = cards => { const vu = new Set(); return cards.filter(c => idxM(c) && !(c.cm && vu.has(c.cm)) && (!c.cm || vu.add(c.cm))); };
// v : cotes additionnées (n cartes) ; ch : variation, donnée seulement si les cartes qui comptent pèsent au moins la moitié de l'indice
const agg = (cards) => { let v = 0, vk = 0, v7 = 0, v30 = 0, n = 0; for (const c of idxUniq(cards)) { const m = idxM(c); v += m[0]; n++; if (m[3]) { vk += m[0]; v7 += m[1]; v30 += m[2]; } } return { v, ch: v30 && vk >= v / 2 ? (PKM ? vk : v7) / v30 - 1 : null, n }; }; // Pokémon : les cotes contre le prix moyen vendu 30 j
let SIDX = new Map();
function setIndex(sIdx, cartes) {
  if (SIDX.has(sIdx)) return SIDX.get(sIdx);
  const cs = idxUniq(cartes || CARDS.filter(c => c.s === sIdx));
  const top = cs.slice().sort((a, b) => idxM(b)[0] - idxM(a)[0]).slice(0, 3);
  const r = { full: agg(cs), top: Object.assign(agg(top), { cards: top }), set: DB.sets[sIdx], s: sIdx };
  SIDX.set(sIdx, r); return r;
}
function setIndexPanel(sIdx) {
  const x = setIndex(sIdx); if (x.full.n < 3) return '';
  return `<div class="pad" style="margin-top:12px"><div class="panel stack" style="gap:10px">
    <div class="between"><b style="font-size:var(--t-m)">Indices de ce set</b><a class="small" href="#/indices">tous les indices</a></div>
    <div class="idx2"><div><div class="small">Set complet · ${x.full.n} cartes</div><div class="num" style="font-weight:700;font-size:var(--t-l)">${eur(x.full.v)}</div><div class="small">${pct(x.full.ch)} sur 30 j</div></div>
    <div><div class="small">Top 3 · cartes phares</div><div class="num" style="font-weight:700;font-size:var(--t-l)">${eur(x.top.v)}</div><div class="small">${pct(x.top.ch)} sur 30 j</div></div></div>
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
        const cs = etat.groupes[etat.i++], x = Object.assign(agg(cs), { set: cs[0].set, s: cs[0].s, top: setIndex(cs[0].s, etat.tous.get(cs[0].s)).top });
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
   un lien Cardmarket compté une fois), et sa variation (voir VAR_VENTES). Un Pokémon n'est classé en hausse ou en baisse que si au moins 5 de ses 10 cartes se vendent
   assez pour compter, et si sa cote moyenne fait au moins 2 € : sinon une seule vente ferait le classement.
   Variation (VAR_VENTES, choisie par Jérémie le 29/11/2026) : la cote du jour contre le prix moyen vendu sur 30 jours penche
   toujours vers la baisse sur un grand groupe de cartes (la cote est la plus basse des moyennes 7 j et 30 j : le 29/11/2026,
   −10 % dans chaque tranche, 18 Pokémon en hausse pour 500 en baisse). On compare donc le prix moyen vendu sur 7 jours à celui
   sur 30 jours, carte par carte, et on garde la médiane (une seule carte qui s'envole ne fait pas le classement). */
const POKE_TOP = 10, POKE_MIN = 5, POKE_MIN_V = 2, VAR_VENTES = true;
const varCarte = c => { const m = idxM(c); return VAR_VENTES ? m[1] / m[2] - 1 : idxCardCh(c); };
function varGroupe(cards) {
  const k = cards.filter(c => idxM(c)[3]);
  if (!VAR_VENTES) return { ch: agg(cards).ch, k: k.length };
  const a = k.map(c => idxM(c)[1] / idxM(c)[2] - 1).sort((x, y) => x - y), n = a.length;
  return { ch: n ? (n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : null, k: n };
}
/* Onglet des indices déjà calculé ? Sinon l'écran s'affiche tout de suite avec « Calcul en cours… »,
   le calcul se fait juste après (idxPrepare), puis les résultats remplacent le symbole. */
function idxPret() {
  if (idxTab === 'sets') return !!(IDX && IDX.setsPret());
  if (idxTab === 'pokemon' || idxTab === 'dresseurs') return !PKM || pokeDuCache();
  if (idxTab === 'prix') return !PKM || !!(TIDX && TIDX.cur === userCur());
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
    if (idxTab === 'sets') indices().sets; else if (idxTab === 'prix') tranchesIdx(); else pokeIdx();
    if (app.dataset.r === 'indices') render(true);
  }, 16); });
}
/* Onglets suivants calculés d'avance (13/12/2026, « le passage de Vintage 100 à Par set
   n'est toujours pas fluide ») : les sets par petits morceaux. Le toucher sur
   « Par set » affiche alors tout de suite le résultat, sans « Calcul en cours… ». */
let idxAvT = 0;
function idxAvance() {
  // Pas par requestIdleCallback : la nébuleuse anime l'écran sans arrêt et les temps morts n'arrivaient que toutes les 3 s.
  // Morceaux de 8 ms toutes les 24 ms, après le tracé des courbes : l'écran garde ses images, les sets sont prêts en 2 à 3 s.
  if (idxAvT || (IDX && IDX.setsPret())) return; // les Pokémon : pokeFond()
  const pas = () => {
    idxAvT = 0;
    if (app.dataset.r !== 'indices') return;
    const I = indices();
    if (I.setsPret()) return;
    if (idxTab !== 'sets') I.setsEtape(8);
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
const PIDX_K = 'pidx1';
function pokeGarde() {
  const pk = x => ({ d: x.dex, k: x.nom, c: x.cards.map(c => c.key), n: x.n, a: x.avg, h: x.ch });
  const dix = o => ({ up: o.up.slice(0, 10).map(pk), down: o.down.slice(0, 10).map(pk), all: o.all.slice().sort((a, b) => b.avg - a.avg).slice(0, 10).map(pk) });
  try { localStorage.setItem(STORE + PIDX_K, JSON.stringify({ p: priceDate(), n: CARDS.length, ...dix(PIDX), dr: dix(PIDX.dr) })); } catch (e) { /* appareil plein : on recalculera */ }
}
function pokeDuCache() {
  if (PIDX) return true;
  if (PETAT || !PKM) return false;
  const j = load(PIDX_K, null);
  if (!j || !j.dr || !priceDate() || j.p !== priceDate() || j.n !== CARDS.length) return false;
  const un = x => { const cards = x.c.map(k => BYKEY.get(k)).filter(Boolean); if (!cards.length) return null;
    return { dex: x.d, nom: x.k, name: x.d ? speciesName(x.d) || cardName(cards[0]) : cardName(cards[0]), cards, n: x.n, avg: x.a, ch: x.h }; };
  const L = a => (a || []).map(un).filter(Boolean);
  PIDX = { all: L(j.all), up: L(j.up), down: L(j.down), dr: { all: L(j.dr.all), up: L(j.dr.up), down: L(j.dr.down) }, cache: true };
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
  pokeGarde();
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
  const pas = () => {
    pokeFondT = 0;
    if (PIDX || !PKM) return;
    const ici = app.dataset.r === 'indices';
    if ((ici && idxTab === 'sets' && IDX && !IDX.setsPret()) || (window.callitBusy && window.callitBusy())) { pokeFondT = setTimeout(pas, 500); return; } // les sets ou un live d'abord
    pokeEtape(ici ? 8 : 5);
    if (!PIDX) pokeFondT = window.requestIdleCallback ? requestIdleCallback(pas, { timeout: ici ? 200 : 3000 }) : setTimeout(pas, ici ? 16 : 60);
  };
  pokeFondT = setTimeout(pas, app.dataset.r === 'indices' ? 400 : 3000); // après l'affichage de l'écran et de ses animations
}
/* Évolution des prix par tranche (29/11/2026) : toutes les cartes cotées (versions anglaises), rangées selon leur cote dans
   la devise affichée. Variation de la tranche : ses cotes additionnées contre son prix moyen vendu sur 30 jours (règle des indices). */
const TRANCHES = [5, 10, 25, 50, 100, 250, 500];
let TIDX = null;
function tranchesIdx() {
  if (TIDX && TIDX.cur === userCur()) return TIDX;
  const T = TRANCHES.map(t => t * echDevise()), cs = idxUniq(CARDS.filter(c => !c.x && c.set.reg === 'en')), b = T.length + 1;
  const g = Array.from({ length: b }, () => []);
  for (const c of cs) { const u = toUser(idxM(c)[0]); let i = T.findIndex(t => u < t); if (i < 0) i = b - 1; g[i].push(c); }
  const m = v => money(v, null, 0);
  TIDX = g.map((cards, i) => {
    const a = agg(cards), up = cards.filter(c => idxM(c)[3] && varCarte(c) > 0.05).length, dn = cards.filter(c => idxM(c)[3] && varCarte(c) < -0.05).length;
    const label = i === 0 ? F('Moins de {0}', m(T[0])) : i === b - 1 ? F('Plus de {0}', m(T[b - 2])) : F('{0} à {1}', m(T[i - 1]), m(T[i]));
    return { label, n: a.n, ch: varGroupe(cards).ch, up, dn };
  });
  TIDX.cur = userCur();
  return TIDX;
}
// Ligne d'un Pokémon : sa carte la plus chère, sa cote moyenne (top 10) et sa variation
const pokeRow = x => `<a class="line" href="${x.dex ? '#/recherche?dex=' + x.dex : '#/recherche?q=' + encodeURIComponent(x.name)}"><span class="thumb">${cimg(x.cards[0])}</span><span class="mid"><b>${esc(x.name)}</b><span>${F('Top {0} : cote moyenne', x.n)}</span></span><span class="px"><b class="num">${eurC(x.avg)}</b>${pct(x.ch)}</span></a>`;
// Ligne d'une tranche de prix
const trancheRow = t => `<div class="line"><span class="mid"><b>${esc(t.label)}</b><span>${F('{0} cartes · {1} en hausse, {2} en baisse', t.n.toLocaleString(LOCALE), t.up.toLocaleString(LOCALE), t.dn.toLocaleString(LOCALE))}</span></span><span class="px">${pct(t.ch)}</span></div>`;
// Accueil Marché : top 3 et flop 3 des Pokémon, puis les tranches
function pokeMarcheBlock() {
  if (!PKM) return '';
  const P = pokeIdx(), T = tranchesIdx().filter(t => t.n);
  if (!P.up.length && !P.down.length) return '';
  return `<div class="sect between"><h2 class="h2" style="font-family:var(--sans)">Par Pokémon</h2><span class="sub">cette semaine</span></div>
  <div class="list">${P.up.slice(0, 3).map(pokeRow).join('')}</div>
  <div class="sect between" style="padding-top:10px"><h2 class="h2" style="font-family:var(--sans);font-size:var(--t-m)">En baisse</h2></div>
  <div class="list">${P.down.slice(0, 3).map(pokeRow).join('')}</div>
  <div class="pad" style="margin-top:8px"><a class="btn small" href="#/indices" data-act="idx" data-v="pokemon">Tous les Pokémon</a></div>
  <div class="sect between"><h2 class="h2" style="font-family:var(--sans)">Par tranche de prix</h2><span class="sub">cette semaine</span></div>
  <div class="list">${T.map(trancheRow).join('')}</div>`;
}
// Accueil Galerie : seulement le Pokémon en vogue (celui dont le top 10 monte le plus)
function pokeVogueBlock() {
  if (!PKM) return '';
  const x = pokeIdx().up[0]; if (!x) return '';
  return `<div class="sect"><div class="small eyebrow">Le Pokémon en vogue cette semaine</div></div>
  <div class="list"><a class="line" href="#/recherche?dex=${x.dex}"><span class="thumb">${cimg(x.cards[0])}</span><span class="mid"><b>${esc(x.name)}</b><span>${F('Top {0} : cote moyenne', x.n)}</span></span><span class="px"><b class="num">${eurC(x.avg)}</b>${pct(x.ch)}</span></a></div>`;
}
const pct = ch => { if (ch == null) return '—'; const r = Math.round(ch * 1000) / 10; return r === 0 ? `<span style="font-weight:700">0 %</span>` : `<span class="${r > 0 ? 'gain' : 'loss'}" style="font-weight:700">${r > 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %</span>`; };
let idxTab = 'vintage';
const ixLigne = (href, thumb, title, sub, v, ch, card) => `<a class="line" href="${href}">${thumb ? `<span class="thumb">${cimg(thumb)}</span>` : ''}<span class="mid"><b>${esc(title)}</b><span>${sub}</span></span><span class="px"><b class="num">${card ? eurC(v) : eur(v)}</b>${pct(ch)}</span></a>`;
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
function ixRevele(el, delai = 0) {
  if (!el || calmMotion()) return;
  [...el.children].filter(c => !c.classList.contains('aa-bg')).forEach(c => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: delai, easing: 'ease-out', fill: 'backwards' }));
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
  [...hote.parentNode.children].filter(el => el !== hote && hote.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).slice(0, 6)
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
  sets: 'Deux indices par set : le set complet (une carte de chaque, version anglaise) et le top 3 (ses trois cartes les plus chères), avec leur variation sur 30 jours.',
  dresseurs: 'Les cartes Dresseur regroupées par nom (Lilie, Cynthia, Ultra Ball…) : la cote moyenne de leurs 10 cartes les plus chères (versions anglaises). L’évolution compare le prix moyen vendu cette semaine à celui du mois.',
  prix: 'Toutes les cartes cotées (versions anglaises), rangées selon leur cote. L’évolution compare le prix moyen vendu cette semaine à celui du mois (la carte du milieu de chaque tranche).',
  pokemon: 'Pour chaque Pokémon : la cote moyenne de ses 10 cartes les plus chères (versions anglaises). L’évolution compare le prix moyen vendu cette semaine à celui du mois.',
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
  const row = ixLigne;
  if (!PKM && idxTab !== 'vintage' && idxTab !== 'sets') idxTab = 'vintage'; // onglets propres à Pokémon
  let body = '';
  if (!idxPret() && idxTab === 'sets') body = `<div class="ix-calcul ix-calcul-court" role="status"><span class="cl-mix" style="font-size:26px"></span>${tr('Calcul en cours…')}</div><div id="ixpartiel" aria-live="off"></div>`;
  else if (!idxPret()) body = `<div class="ix-calcul" role="status"><span class="cl-mix" style="font-size:26px"></span>${tr('Calcul en cours…')}</div>`;
  else if (idxTab === 'vintage') {
    // 12/12/2026 (demande de Jérémie) : courbe de l'indice à droite sur ordinateur, sous le chiffre sur téléphone ; un petit graphique
    // par carte ; sur ordinateur, rang, année et poids dans l'indice. Les courbes viennent des relevés du matin (indices-courbes.js).
    const nom = PKM ? 'Vintage 100' : 'Top 100', top1 = I.vint.cards.length ? idxM(I.vint.cards[0])[0] : 1;
    const ixRow = (c, i) => { const v = idxM(c)[0], part = v / I.vint.v;
      return `<a class="line ix-line" href="#/carte/${encodeURIComponent(c.key)}"><span class="ix-rk">${i + 1}</span><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span></span>`
        + `<span class="ix-yr">${esc(year(c.set))}</span><span class="ix-part"><span class="ix-bar"><i style="width:${Math.min(100, v / top1 * 100).toFixed(1)}%"></i></span><span>${F('{0} % de l’indice', (part * 100).toLocaleString(LOCALE, { maximumFractionDigits: 1 }))}</span></span>`
        + `<span class="ix-spark" data-i="${i}"></span><span class="px"><b class="num">${eurC(v)}</b>${pct(idxCardCh(c))}</span></a>`; };
    // 12/12/2026 (maquette validée) : bandeau sombre sur la nébuleuse, top 3 en éventail
    const top3 = I.vint.cards.slice(0, 3);
    body = `<div class="pad"><div class="panel ix-panel ix-sombre${PKM ? ' ix-vint' : ''}"><span class="aa-bg" aria-hidden="true"></span><div class="ix-txt"><h2 class="ix-nom">${tr(nom)}</h2><div class="num ix-val${eur(I.vint.v).length > 9 ? ' ix-long' : ''}">${eur(I.vint.v)}</div><div>${pct(I.vint.ch)} <span class="sub">${tr('sur 30 jours')}</span></div>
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

  <div class="pad" style="margin-top:14px"${idxPret() ? "" : " hidden"}><div class="note">${PKM && (idxTab === 'pokemon' || idxTab === 'prix' || idxTab === 'dresseurs') ? F('Calculé sur le guide de prix Cardmarket du {0} (prix moyen vendu cette semaine comparé au mois).', fdate(priceDate())) : `Calculé sur le guide de prix Cardmarket du ${fdate(priceDate())} ${PKM ? '(cotes du jour comparées au prix moyen vendu sur 30 jours).' : '(cote tendance comparée à la moyenne sur 30 jours).'}`}</div></div>
  ${tabs('')}`;
}

/* Fiche carte : en haut, l'image, le prix et la décision (Ajouter, Envie) ; le reste dans des onglets.
   Une seule variation s'affiche (celle du bloc prix, la même règle que la cote). */
let ficheTab = 'prix';
// Variation affichée en haut de la fiche : Pokémon = la cote du jour contre le prix moyen vendu sur 30 jours (q.dc, la même que
// la courbe « 1 mois » et que « Ça bouge ») ; autres jeux = tendance contre moyenne sur 30 jours. null quand on ne peut rien dire.
// Version montrée par la carte 3D (choix « Normale / Reverse », fiche-reflets.js) : la cote du haut de la fiche et du dos
// suit cette version (15/12/2026, Jérémie : « ça ne change pas le prix si je le passe en reverse »)
let FICHE_REV = '';
function ficheCote(c) {
  const qh = PKM && FICHE_REV === c.key ? quoteHolo(c) : null;
  return qh ? { pr: qh.v, q: qh, rev: true } : { pr: price(c), q: PKM ? quote(c) : null, rev: false };
}
window.CallItFicheRev = (c, on) => {
  const avant = FICHE_REV; FICHE_REV = on ? c.key : FICHE_REV === c.key ? '' : FICHE_REV;
  if (avant === FICHE_REV) return;
  const fp = document.querySelector('.fc-top .fc-price'); if (fp) fp.outerHTML = fichePrice(c);
  if (window.CallItFiche3DCote) window.CallItFiche3DCote(c);
};
function ficheDelta(c) {
  if (PKM) { const q = ficheCote(c).q; if (!q || q.src !== 'moy' || !(q.v >= 1) || q.dc == null) return null; return { d: Math.round(q.dc * 100), weak: q.conf === 0 }; }
  const t = pf(c, 'trend'), lo = pf(c, 'low'), a30 = pf(c, 'avg30'), m = t != null ? t : lo;
  return m != null && a30 ? { d: Math.round((m - a30) / a30 * 100), weak: false } : null;
}
function fichePrice(c, lang) {
  const fc = ficheCote(c), pr = fc.pr;
  if (!(pr > 0)) return `<div class="panel fc-price"><div class="fc-lab">${tr(evRare(c) ? 'Pas de cote' : 'Pas encore de cote')}</div><div class="small">${c.cml ? F('La version la moins chère de cette carte (toutes impressions) est à {0} sur Cardmarket.', `<b>${eur(c.cml)}</b>`) : evRare(c) ? tr('Carte de récompense très rare, absente de Cardmarket.') : c.set.reg === 'ja' ? tr('Les cartes asiatiques sont peu vendues en Europe.') : ''}</div>${offresBtn(c)}</div>`;
  const q = fc.q, bas = q && q.src === 'bas', dl = ficheDelta(c);
  const pill = !dl ? '' : `<span class="fc-pill ${dl.weak || !dl.d ? '' : dl.d > 0 ? 'up' : 'down'}">${dl.d > 0 ? '+' : ''}${dl.d} % ${tr('sur 30 jours')}${dl.weak ? ' · ' + tr('à confirmer') : ''}</span>`;
  const src = PKM ? F(fc.rev ? 'Cote Cardmarket du {0}, version reverse' : 'Cote Cardmarket du {0}, toutes langues', new Date((priceDate() || '').slice(0, 10) + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })) : c.pu ? 'TCGplayer (' + tr('États-Unis') + ')' : F('{0}, toutes langues', esc(SRC()));
  return `<div class="panel fc-price"><div class="fc-lab">${bas ? tr('Pas de vente récente. Offre la moins chère :') : tr('Vaut environ')}</div><div class="fc-v num">${eurC(pr)}</div><div class="small">${src}</div>${pill}${offresBtn(c, fc.rev ? fc.q.m[0] : undefined)}</div>`;
}
// « Dans ma collection » : le bloc s'ouvre et se referme en douceur sous le bouton (ficheAjout), sans redessiner la page
function ownedBloc(c) {
  const owned = collection.filter(it => it.key === c.key);
  return owned.length ? `<div class="pad" style="margin-top:14px"><div class="panel fc-owned"><div class="between"><b>${tr('Dans ma collection')}</b><span class="sub">${pl(owned.reduce((s, it) => s + (it.qty || 1), 0), 'exemplaire', 'exemplaires')}</span></div>${owned.map(it => `<div class="line"><span class="mid"><b>${esc(tr(LANG[it.lang] ? LANG[it.lang].name : it.lang))} · ${it.grader ? esc(it.grader + ' ' + (it.grade || '')) : esc(tr('Brute')) + ' · ' + esc((CONDS.find(x => x[0] === it.cond) || ['', '—'])[1])}</b><span>${it.qty > 1 ? it.qty + ' × · ' : ''}${F('payée {0}', it.paid != null ? money(it.paid, it.cur) : '—')}${it.date ? ' · ' + esc(it.date) : ''}${it.note ? ' · ' + esc(it.note) : ''}</span>${ctrLigne(it) ? `<span class="small" style="white-space:normal">${esc(F('Centrage'))} : ${esc(ctrLigne(it))}</span>` : ''}</span><button class="btn small" data-act="edit" data-id="${it.id}">${tr('Modifier')}</button></div>`).join('')}<button type="button" class="linkbtn small" data-act="add" data-key="${esc(c.key)}" style="margin-top:8px">${tr('Ajouter un autre exemplaire')}</button><a class="linkbtn small fc-ana" href="#/scanner?carte=${encodeURIComponent(c.key)}">${tr('Analyser')}</a></div></div>` : '';
}
// Bouton de la fiche : « Ajouter à ma collection » et « Ajoutée » sont posés l'un sur l'autre, le bouton garde donc toujours la même taille.
// Un second clic retire la carte ; si on y a noté quelque chose (prix payé, photo, note…), on demande d'abord.
const ajoutTitre = on => on ? tr('Retirer de ma collection') : tr('Ajouter à ma collection');
const ajoutBtn = (c, on) => `<button class="btn fc-ajout${on ? ' on' : ''}" data-act="ficheajout" data-key="${esc(c.key)}" aria-pressed="${on}" title="${esc(ajoutTitre(on))}" aria-label="${esc(ajoutTitre(on))}"><span>${tr('Ajouter à ma collection')}</span><span>${icon('check', 18)}${tr('Ajoutée')}</span></button>`;
const exVierge = it => (it.qty || 1) === 1 && !Object.entries(it).some(([k, v]) => !['id', 'key', 'lang', 'cond', 'cur', 'qty', 'date'].includes(k) && v != null && v !== '' && v !== false);
function ficheAjoutMaj(c) {
  const b = app.querySelector('.fc-ajout'), z = app.querySelector('.fc-col'); if (!b || !z || b.dataset.key !== c.key) return render();
  const on = collection.some(it => it.key === c.key), html = ownedBloc(c);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = ajoutTitre(on); b.setAttribute('aria-label', ajoutTitre(on));
  const h0 = z.offsetHeight; z.getAnimations().forEach(a => a.cancel());
  if (html) z.firstElementChild.innerHTML = html; // en se refermant, le bloc garde son contenu
  z.classList.toggle('on', on); z.inert = !on;
  const h1 = z.offsetHeight;
  if (h0 !== h1 && !calmMotion() && z.animate) z.animate([{ height: h0 + 'px', opacity: h0 ? 1 : 0 }, { opacity: on ? 1 : 0, offset: on ? .7 : .8 }, { height: h1 + 'px', opacity: on ? 1 : 0 }], { duration: 320, easing: 'cubic-bezier(.3,.8,.3,1)' });
  if (window.CallItFiche3DCote) window.CallItFiche3DCote(c);
}
function ficheAjout(key) {
  const c = BYKEY.get(key); if (!c) return;
  const miens = collection.filter(it => it.key === key);
  if (!miens.length) { quickAdd(key, true); return ficheAjoutMaj(c); }
  const retire = () => {
    collection = collection.filter(it => it.key !== key); miens.forEach(it => markDeleted(it.id, 'card'));
    saveCol(); recordHistory(); ficheAjoutMaj(c);
  };
  if (miens.length > 1 || !exVierge(miens[0])) return ask(F('Retirer cette carte de ta collection ? Ce que tu as noté dessus sera effacé.'), tr('Retirer'), () => { retire(); miens.forEach(it => ctrDbDel(it.id).catch(() => {})); toast('Retirée de ta collection'); });
  retire();
  toastAction(tr('Retirée de ta collection'), motDefaire(), () => {
    if (collection.some(it => it.id === miens[0].id)) return;
    collection.push(miens[0]); deletedIds = deletedIds.filter(x => x.id !== miens[0].id); save('deletedIds', deletedIds);
    saveCol(); recordHistory(); ficheAjoutMaj(c);
  }, 5000);
}
function viewCard(key, params) {
  const c = BYKEY.get(key);
  if (!c) return `<div class="top top-start">${backBtn()}</div>${impasse('Carte introuvable. Elle a peut-être changé de numéro.')}${tabs('')}`;
  const owned = collection.filter(it => it.key === key);
  const pick = c.langs.includes(params.get('lang')) ? params.get('lang') : null; // langue touchée dans l'onglet Infos
  const wantLang = pick || (owned[0] && owned[0].lang) || undefined;
  const nomLang = PKM ? wantLang || prefLang(c) : undefined; // langue du nom du set affiché sur la fiche
  const imgForce = params.get('img') || (pick && isVintage(c) ? pick : undefined);
  const ex = excluded();
  const names = c.langs.filter(l => !(c.inf || []).includes(l)).map(l => `<div class="setrow" style="min-height:40px"><span class="${ex.has(l) ? 'sub' : ''}" style="font-weight:600;font-size:var(--t-m)">${esc(LANG[l].name)}</span><span style="font-size:var(--t-m)" data-noi18n>${esc(c.n[l])}</span></div>`).join(''); // le nom dans chaque langue, jamais traduit (« Bulbizarre » y devenait « Bulbasaur »)
  const sameIll = c.i != null ? CARDS.filter(x => x.i === c.i && x !== c && !isHidden(x)).slice(-12).reverse() : [];
  const VS = { 'prix-': (a, b) => (price(b) || 0) - (price(a) || 0), 'prix+': (a, b) => (price(a) || 1e9) - (price(b) || 1e9), recent: (a, b) => (b.set.date || '').localeCompare(a.set.date || ''), ancien: (a, b) => (a.set.date || '9').localeCompare(b.set.date || '9') };
  const samePoke = c.dex ? CARDS.filter(x => x.dex === c.dex && x !== c && !isHidden(x) && hasImg(x)).sort(VS[verSort]).slice(0, 16) : [];
  const langsSel = visibleLangs(c).length ? visibleLangs(c) : c.langs;
  const ebayDom = ebayDomain();
  const ebay = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(ebayQuery(c, langsSel[0]))}`);
  const w = wished(c.key);
  const imgLangs = isVintage(c) && c.langs.length > 1 ? `<div class="small fc-imgl">${imgForce && imgForce !== 'en' ? `<a href="#/carte/${encodeURIComponent(c.key)}">${tr('Revenir à l\'image nette (anglaise)')}</a>` : `${tr('Image anglaise, plus nette.')} ${tr('Autres langues :')} ${c.langs.filter(l => l !== 'en').slice(0, 3).map(l => `<a href="#/carte/${encodeURIComponent(c.key)}?img=${l}">${LANG[l].short}</a>`).join(' · ')}`}</div>` : '';
  const T = [['prix', tr('Prix')], ['infos', tr('Infos')], ['vendre', tr('Vendre')]];
  // Onglet « Objets » seulement quand des objets à l'image du Pokémon existent (liste dans revenus.js)
  const objetsTab = revExtra('objets', c);
  if (objetsTab) T.push(['objets', tr('Objets')]);
  if (!T.some(t => t[0] === ficheTab)) ficheTab = 'prix';
  const panel = (k, html) => `<div class="fc-panel fp-${k}" role="tabpanel" id="fp-${k}" aria-labelledby="ft-${k}"${ficheTab === k ? '' : ' hidden'}>${html}</div>`;
  // Offres eBay juste sous la cote et la courbe, avant « Détail de la cote » (demande de Jérémie, 05/12/2026 : elles arrivaient au 3e écran)
  const ebayBloc = `  <div class="pad stack" style="margin-top:16px">
    ${evRare(c) ? '' : `<div class="panel fc-ebay" id="fc-ebay" data-q="${esc(ebayApiQuery(c))}" data-key="${esc(c.key)}" data-v="${PKM && c.set && c.set.date && c.set.date < '2021' ? 1 : 0}" hidden></div><div class="panel fc-grad" id="fc-grad"${c.f & 2 ? ' data-ed1="1"' : ''} hidden></div>`}
    <a class="extlink" href="${esc(ebay.url)}" target="_blank" rel="noopener sponsored"><b>${F('Chercher sur eBay.{0}', esc(ebayDom))}</b><span class="small">${esc(linkTag(ebay))}</span></a>
  </div>`;
  // Un seul bloc change d'un onglet à l'autre (24/12/2026) : même place, même hauteur ; les offres et les autres cartes restent dessous.
  const pli = (titre, html) => html ? `<details class="fc-pli"><summary><b>${titre}</b></summary><div class="fc-pli-c">${html}</div></details>` : '';
  const cote = c.p && (!PKM || quote(c));
  const prixTab = cote ? `<div class="fc-lignes fc-hist" id="hist" data-cm="${c.cm || ''}" data-key="${esc(c.key)}">${c.cm ? '<div class="small">Chargement de l’historique…</div>' : '<div class="small">Pas d’historique : cette carte n’est pas sur Cardmarket.</div>'}</div>
    ${pli(tr('Détail de la cote'), (PKM ? coteSection(c, true) : priceSection(c, true)) + '<div id="hist-notes"></div>' + (PKM ? guideLinks([['valeur-carte', 'Combien vaut ta carte ?']]) : ''))}` : priceSection(c);
  const infosTab = `<div class="fc-lignes fc-facts">
    ${c.set.reg === 'ja' && c.n.ja && c.n.ja !== cardName(c) && !(c.n.en && c.n.ja === c.n.en) ? `<div class="setrow"><span>${tr('Nom japonais')}</span><b>${esc(c.n.ja)}</b></div>` : ''}
    <div class="setrow"><span>${tr('Set')}</span><a href="#/recherche?set=${c.s}"><b>${esc(setName(c.set, nomLang))}</b></a></div>
    <div class="setrow"><span>${tr('Numéro')}</span><b>${esc(numLabel(c))}</b></div>
    ${c.ev ? `<div class="setrow"><span>${tr('Distribuée lors de')}</span><b>${esc(c.ev)}</b></div>` : ''}
    ${year(c.set) ? `<div class="setrow"><span>${tr('Année')}</span><b>${year(c.set)}</b></div>` : ''}
    ${rarFr(c) ? `<div class="setrow"><span>${tr('Rareté')}</span><b>${esc(rarFr(c))}</b></div>` : ''}
    ${ill(c) ? `<div class="setrow"><span>${tr('Illustrateur')}</span><span class="row" style="gap:8px"><a href="${artistHref(ill(c))}"><b>${esc(ill(c))}</b></a>${followBtn(ill(c), true)}</span></div>` : ''}
    <div class="setrow" style="border-bottom:0"><span>${tr('Langues')}</span>${PKM ? ficheLangChips(c, nomLang) : langChips(c)}</div>
    ${imgLangs}
  </div>
  ${pli(tr('À savoir'), aSavoir(c) + knownErrors(c))}
  ${c.x || !names ? '' : pli(tr('Noms selon la langue'), names)}
  ${authGuide(c)}`;
  const q0 = PKM ? quote(c) : null, basV = pf(c, 'low'), sites = window.CallItVendre ? CallItVendre.sites() : [];
  const vendreTab = `<div class="fc-lignes fc-facts">
    ${price(c) > 0 ? `<div class="setrow"><span>${tr('Cote')}</span><b class="num">${eurC(price(c))}</b></div>` : ''}
    ${q0 && q0.src === 'moy' && q0.v >= 1 ? `<div class="setrow"><span>${tr('La plupart des ventes')}</span><b class="num">${F('{0} à {1}', eurR(q0.lo), eurR(q0.hi))}</b></div>` : ''}
    ${basV > 0 ? `<div class="setrow"><span>${tr('Offre la moins chère')}</span><b class="num">${eur(basV)}</b></div>` : ''}
    ${sites.map(([k, n]) => `<a class="setrow fc-site vd-entry" href="#/vendre/${encodeURIComponent(c.key)}?sur=${k}"><span>${F('Créer l’annonce {0}', esc(n))}</span><b>›</b></a>`).join('')}
  </div>`;
  const offres = ebayBloc + cmOffers(c, langsSel) + `
  <div class="pad stack" style="margin-top:16px">
    <label class="panel fc-anylang"><span><b>${tr('Toutes les langues me vont')}</b><span class="small">${tr('Cette carte s\'affichera dans toutes les langues')}</span></span><span class="sw"><input type="checkbox" data-act="anylang" data-key="${esc(c.key)}" ${anyLang.has(c.key) ? 'checked' : ''}><i></i></span></label>
  </div>`;
  return `<div class="top top-start">${backBtn()}<h1 class="title">${esc(cardName(c))}</h1><button class="iconbtn" data-act="fshare" data-key="${esc(c.key)}" aria-label="${esc(tr('Partager'))}">${icon('share')}</button></div>
  <div class="fiche"><div class="fiche-a pad"><div class="fiche-img">${cimg(c, { big: true, eager: true, lang: wantLang, force: imgForce })}</div>
  <div class="fc-meta small"><a href="#/recherche?set=${c.s}">${esc(setName(c.set, nomLang))}</a> · ${esc(numLabel(c))}${year(c.set) ? ' · ' + year(c.set) : ''}${c.f & 2 ? ' · ' + tr('existe aussi en 1re édition') : ''}${(a => a.length ? `<br><span class="fc-noms">${a.map(n => `<span${latin(n) ? '' : ' lang="' + (c.set.reg === 'ja' && /[\u3040-\u30ff]/.test(n) ? 'ja' : 'und') + '"'}>${esc(n)}</span>`).join(' · ')}</span>` : '')(autresNoms(c, cardName(c)))}${c.ev ? '<br>' + esc(c.ev) : ''}</div></div>
  <div class="fiche-b"><div class="pad fc-top">${fichePrice(c, wantLang)}</div>
  <div class="pad btns" style="margin-top:12px">${ajoutBtn(c, !!owned.length)}<button class="btn wishbtn${w ? ' on' : ''}" data-act="heart" data-key="${esc(c.key)}" aria-pressed="${!!w}">${icon('heart', 18)} ${w ? tr('Dans mes envies') : tr('Envie')}</button></div>
  ${w ? `<div class="pad small" style="margin-top:6px">${F('Dans « {0} »', esc((wish.folders.find(f => f.id === w.folder) || {}).name || ''))}${w.max != null ? ' · max ' + money(wishMax(w)) : ''} · <a href="#" data-act="wishsheet" data-key="${esc(c.key)}">${tr('Ranger / prix max')}</a></div>` : ''}
  <div class="fc-col${owned.length ? ' on' : ''}"${owned.length ? '' : ' inert'}><div>${ownedBloc(c)}</div></div>
  <div class="fc-tabs${T.length > 4 ? ' fc-tabs-5' : ''}" role="tablist" aria-label="${esc(tr('Sections de la fiche'))}">${T.map(([k, l]) => `<button role="tab" id="ft-${k}" aria-controls="fp-${k}" aria-selected="${ficheTab === k}" data-act="ftab" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="pad"><div class="panel fc-bloc${cote ? ' fc-egal' : ''}">${panel('prix', prixTab)}${panel('infos', infosTab)}${panel('vendre', vendreTab)}${objetsTab ? panel('objets', objetsTab) : ''}</div></div>
  <div class="fc-suite">${offres}</div>
  </div></div>
  ${c.x ? `<div class="pad" style="margin-top:12px"><div class="note">${tr(c.cc ? 'Pas encore de détails pour cette carte.' : 'Pas encore d’image ni de détails pour cette carte.')}</div></div>` : neighbours(c)}
  ${window.CallItEnsembles ? CallItEnsembles.bloc(c) : ''}
  ${samePoke.length ? `<div class="sect between"><h2 class="h2">${F('Autres versions de {0}', esc(speciesName(c.dex) || cardName(c)))}</h2><a class="sub" href="#/recherche?dex=${c.dex}">tout voir</a></div><div class="pad chips scroll" style="padding-bottom:10px">${[['prix-', 'Prix ↓'], ['prix+', 'Prix ↑'], ['recent', 'Plus récentes'], ['ancien', 'Plus anciennes']].map(([k, l]) => `<button class="chip${verSort === k ? ' on' : ''}" data-act="vsort" data-v="${k}">${l}</button>`).join('')}</div><div class="hrow versions">${samePoke.map(x => tile(x, { meta: (verSort.startsWith('prix') ? (price(x) ? eurC(price(x)) : 'sans cote') : year(x.set)) + ' · ' + setName(x.set) })).join('')}</div>` : ''}
  ${sameIll.length ? `<div class="sect between"><h2 class="h2">Du même illustrateur</h2><a class="sub" href="${artistHref(ill(c))}">tout voir</a></div><div class="hrow">${sameIll.map(x => tile(x)).join('')}</div>` : ''}
  <div style="height:20px"></div>${tabs('')}`;
}

let verSort = 'prix-';

/* Offres Cardmarket filtrées par langue et par état. CallIt! ne lit pas les offres : le lien ouvre la page
   produit de Cardmarket avec ses propres filtres (language = numéro de langue Cardmarket,
   minCondition = 1 Mint … 7 Poor) ; les offres y sont classées de la moins chère à la plus chère. */
let cmCond = null; // état choisi sur la fiche (sinon l'état minimum des réglages)
const cmProductUrl = (c, langs, cond) => {
  const ids = langs.map(l => CM_LANG[l]).filter(Boolean);
  return `https://www.cardmarket.com/fr/${GI.cm}/Products?idProduct=${c.cm}${ids.length ? '&language=' + ids.join(',') : ''}&minCondition=${COND_RANK[cond] + 1}`;
};
/* Accès direct à Cardmarket depuis le haut de la fiche et les résultats de recherche (28/11/2026), comme le bouton du
   Mode Live : même page que « Premier prix par langue » (cmProductUrl), filtrée sur l'état minimum choisi et sur la langue
   (celle de l'exemplaire ou du lien, sinon les langues affichées, sinon toutes). CallIt! ne lit rien sur Cardmarket et ce
   n'est pas un lien partenaire : s'il le devient, l'écrire à côté du bouton. Sans produit connu : recherche par nom. */
// Bouton de la fiche : ouvre la fenêtre « Voir les offres » (langue + état minimum, puis eBay ou Cardmarket ; eBay toujours avant Cardmarket, demande de Jérémie du 30/11/2026)
/* « Voir les offres » (04/12/2026, choix de Jérémie) : les annonces eBay (brute, gradée, Europe) et les offres Cardmarket sont
   déjà dans l'onglet Prix ; le bouton y descend au lieu d'ouvrir une fenêtre. « dès … » = l'offre la moins chère sur Cardmarket. */
/* Logo eBay officiel (14/12/2026, demande de Jérémie) : partenaire eBay Partner Network depuis le 26/11. Règles EPN lues le 14/12 :
   logo actuel, jamais déformé, recadré, recoloré, ni ombré ni entouré, jamais au milieu d'une phrase. Tracé repris tel quel du logo de
   ebay.fr (les 4 couleurs officielles) ; posé sur un fond blanc (.ebay-marque) pour rester lisible en thème sombre. */
const EBAY_LOGO = '<svg class="ebay-logo" viewBox="0 0 122 48.592" role="img" aria-label="eBay"><path fill="#F02D2D" d="M24.355 22.759c-.269-5.738-4.412-7.838-8.826-7.813-4.756.026-8.544 2.459-9.183 7.915zM6.234 26.93c.364 5.553 4.208 8.814 9.476 8.785 3.648-.021 6.885-1.524 7.952-4.763l6.306-.035c-1.187 6.568-8.151 8.834-14.145 8.866C4.911 39.844.043 33.865-.002 25.759c-.05-8.927 4.917-14.822 15.765-14.884 8.628-.048 14.978 4.433 15.033 14.291l.01 1.625z"/><path fill="#0968F6" d="M46.544 35.429c5.688-.032 9.543-4.148 9.508-10.32s-3.947-10.246-9.622-10.214-9.543 4.148-9.509 10.32 3.974 10.245 9.623 10.214zM30.652.029l6.116-.034.085 15.369c2.978-3.588 7.1-4.65 11.167-4.674 6.817-.037 14.412 4.518 14.468 14.454.045 8.29-5.941 14.407-14.422 14.454-4.463.026-8.624-1.545-11.218-4.681a33.237 33.237 0 01-.19 3.731l-5.994.034c.09-1.915.185-4.364.174-6.322z"/><path fill="#FFBD14" d="M77.282 25.724c-5.548.216-8.985 1.229-8.965 4.883.013 2.365 1.94 4.919 6.7 4.891 6.415-.035 9.826-3.556 9.794-9.289v-.637c-2.252.02-5.039.054-7.529.152zm13.683 7.506c.01 1.778.071 3.538.232 5.1l-5.688.032a33.381 33.381 0 01-.225-3.825c-3.052 3.8-6.708 4.909-11.783 4.938-7.532.042-11.585-3.915-11.611-8.518-.037-6.665 5.434-9.049 14.954-9.318 2.6-.072 5.529-.1 7.945-.116v-.637c-.026-4.463-2.9-6.285-7.854-6.257-3.68.021-6.368 1.561-6.653 4.2l-6.434.035c.645-6.566 7.53-8.269 13.595-8.3 7.263-.04 13.406 2.508 13.448 10.192z"/><path fill="#92C821" d="M91.939 19.852l-4.5-8.362 7.154-.04 10.589 20.922 10.328-21.02 6.486-.048-18.707 37.251-6.85.039 5.382-10.348-9.887-18.393"/></svg>';
const ebayMarque = () => `<span class="ebay-marque">${EBAY_LOGO}</span>`;
window.EBAY_LOGO = EBAY_LOGO;
function offresBtn(c, bas) { // bas : offre la moins chère de la version montrée (reverse choisie sur la carte 3D)
  const low = bas !== undefined ? bas : pf(c, 'low');
  return `<button type="button" class="fc-offres" data-act="offres"><span>${tr('Voir les offres')}<small class="fc-marques">${ebayMarque()}<span>· Cardmarket</span></small></span><span class="p">${low > 0 ? F('dès {0}', eur(low)) : ''}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button>`;
}
function allerAuxOffres() {
  const e = document.getElementById('fc-ebay'), cible = e && !e.hidden ? e : app.querySelector('.fc-suite .extlink');
  if (cible) cible.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function cmQuick(c, lang) {
  return `<button class="btn small soft fc-cm" data-act="cmgo" data-key="${esc(c.key)}"${lang ? ` data-lang="${esc(lang)}"` : ''} aria-label="${esc(F('Voir les offres de {0} sur eBay ou Cardmarket', cardName(c)))}"><span class="fc-cm-t fc-marques">${ebayMarque()}<span>· Cardmarket</span></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
}
// Petit lien des résultats de recherche (la vignette entière reste le lien vers la fiche) : ouvre la même fenêtre
const cmGo = c => `<span class="cm-go" role="button" tabindex="0" data-act="cmgo" data-key="${esc(c.key)}" aria-label="${esc(F('Voir les offres de {0} sur eBay ou Cardmarket', cardName(c)))}">${tr('Offres')} ↗</span>`;
/* Fenêtre « Voir les offres » (28/11/2026, demande de Jérémie) : on choisit la langue parmi ses langues (Réglages > Langues)
   et l'état minimum, puis on part sur Cardmarket (page déjà filtrée langue + état) ou sur eBay (recherche avec le nom de la
   carte dans la langue choisie ; eBay n'a pas de filtre d'état fiable pour les cartes, les vendeurs l'écrivent librement).
   Les choix restent pour la session (l'état est le même que les puces de l'onglet Prix). */
let cmLangSel = null; // null = toutes mes langues
// opts.cond : état de départ (lots du Mode Live : l'état choisi pour la carte) ; opts.keep : ne pas redessiner l'écran à la fermeture
function openCmSheet(key, lang0, opts) {
  const c = BYKEY.get(key); if (!c) return; opts = opts || {};
  const mine = (visibleLangs(c).length ? visibleLangs(c) : c.langs).filter(l => !(c.inf || []).includes(l));
  let lang = mine.length === 1 ? mine[0] : [lang0, cmLangSel].find(l => l && mine.includes(l)) || null;
  let cond = COND_RANK[opts.cond] != null ? opts.cond : COND_RANK[cmCond] != null ? cmCond : S.minCond;
  // opts.doc : document où ouvrir la fenêtre (la fenêtre flottante du Mode Live a le sien, sinon la fenêtre s'ouvrait cachée derrière, 14/12/2026)
  const doc = opts.doc || document;
  const d = doc.createElement('dialog'); d.className = 'sheet cm-sheet';
  const draw = () => {
    const ls = lang ? [lang] : mine;
    const cmUrl = !c.cm ? `https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}` : cmProductUrl(c, ls.filter(l => CM_LANG[l]).length === c.langs.filter(l => CM_LANG[l]).length ? [] : ls.filter(l => CM_LANG[l]), cond);
    const ql = lang || ls[0];
    const eb = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(PKM ? cardName(c, ql) + ' ' + numLabel(c) + (lang && EBAY_WORD[lang] ? ' ' + EBAY_WORD[lang] : '') : (c.n.en || cardName(c)) + ' ' + c.num + (GAME === 'mtg' ? ' ' + c.set.name.en : ''))}`);
    const chip = (on, act, v, l) => `<button type="button" class="chip${on ? ' on' : ''}" data-${act}="${v}" aria-pressed="${on}">${l}</button>`;
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b style="font-size:var(--t-l)">${esc(cardName(c))}</b><span class="sub">${esc(numLabel(c))}</span></div>
    <div class="stack" style="gap:8px"><div class="small" style="font-weight:600">${tr('Langue')}</div><div class="chips wrap">${mine.length > 1 ? chip(!lang, 'l', '', esc(tr('Toutes mes langues'))) : ''}${mine.map(l => chip(lang === l || mine.length === 1, 'l', l, langFlag(l) + esc(tr(LANG[l].name)))).join('')}</div>
    ${S.excluded.length ? '' : `<a class="small" href="#/langues">${tr('Choisir mes langues dans les réglages')}</a>`}</div>
    <div class="stack" style="gap:8px"><div class="small" style="font-weight:600">${tr('État minimum')}</div><div class="chips wrap">${CONDS.slice(0, 6).map(([k, n]) => chip(k === cond, 'c', k, `${condDot(k)}${k}<span class="cnd-n">${esc(tr(n))}</span>`)).join('')}</div></div>
    <div class="cm-go-row"><a class="btn ebay-btn" href="${esc(eb.url)}" target="_blank" rel="noopener${eb.partner ? ' sponsored' : ''}" aria-label="${esc(tr('Voir sur eBay'))}">${EBAY_LOGO}<span aria-hidden="true">↗</span></a><span class="small">${esc(lang ? F('Annonces en {0}', langNames([lang])[0]) : tr('Toutes les annonces'))} · ${tr('état non filtré')}<br>${esc(linkTag(eb))}</span></div>
    <div class="cm-go-row"><a class="btn" href="${esc(cmUrl)}" target="_blank" rel="noopener">Cardmarket ↗</a><span class="small">${c.cm ? esc([lang ? tr(LANG[lang].name) : tr('Toutes mes langues'), cond === 'MT' ? 'Mint' : F('{0} ou mieux', cond)].join(' · ')) : tr('recherche par nom')}<br>${tr('lien externe, sans commission')}</span></div>
    <div class="btns"><button class="btn" value="close">${tr('Fermer')}</button></div></form>`;
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-l],[data-c]');
    if (b) { if (b.dataset.c != null) { cond = b.dataset.c; cmCond = cond; } else { lang = b.dataset.l || null; cmLangSel = lang; } draw(); return; }
    if (e.target === d) d.close();
  });
  d.addEventListener('close', () => { d.remove(); if (!opts.keep) render(); });
  draw(); doc.body.appendChild(d); d.showModal();
}
function cmOffers(c, langsSel) {
  if (!c.cm) return `<div class="pad stack" style="margin-top:16px"><a class="extlink" href="https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}" target="_blank" rel="noopener"><b>Chercher sur Cardmarket</b><span class="small">lien externe, sans commission</span></a></div>`;
  const cond = COND_RANK[cmCond] != null ? cmCond : S.minCond;
  const langs = langsSel.filter(l => CM_LANG[l]);
  const condLabel = cond === 'MT' ? 'Mint' : F('{0} ou mieux', cond);
  // L'état est déjà choisi juste au-dessus (pastilles) : pas besoin de le répéter sur chaque ligne (04/12/2026, Jérémie)
  const row = (label, ls) => `<a class="extlink" href="${cmProductUrl(c, ls, cond)}" target="_blank" rel="noopener" aria-label="${esc(label.replace(/<[^>]+>/g, '') + ' · ' + condLabel)}"><b>${label}</b><span class="small" aria-hidden="true">↗</span></a>`;
  return `<div class="sect between"><h2 class="h2">Premier prix par langue</h2><span class="sub">Cardmarket</span></div>
  <div class="pad"><div class="small" style="font-weight:600;margin-bottom:6px">État minimum</div></div>
  <div class="pad chips scroll">${CONDS.slice(0, 6).map(([k, n]) => `<button class="chip${k === cond ? ' on' : ''}" data-act="cmcond" data-v="${k}" aria-pressed="${k === cond}">${condDot(k)}${k}<span class="cnd-n">${esc(tr(n))}</span></button>`).join('')}</div>
  <div class="pad stack" style="margin-top:10px">
    <div class="cm-langs">${langs.map(l => row(langFlag(l) + esc(tr(LANG[l].name)), [l])).join('')}</div>
    ${langs.length > 1 ? row(esc(tr('Toutes mes langues')), langs) : ''}
    ${langs.length ? '' : row('Toutes les langues', [])}
    <div class="small">Liens externes, sans commission. CallIt! ne lit pas les offres à ta place.</div>
  </div>`;
}
/* Collection (Galerie) et Portefeuille (Marché) : toutes mes cartes s'y voient, quel que soit leur état
   (le réglage « État minimum » ne sert qu'aux achats) */
let groupBy = GAME === 'pkm' || GAME === 'mtg' ? 'ill' : 'set';
// Compléments de collection.js (ajouter un set, ajout rapide après un scan, courbe de valeur). Sans ce fichier, rien ne s'affiche à leur place.
const revExtra = (k, ...a) => { try { return window.CallItRevenus && window.CallItRevenus[k] ? window.CallItRevenus[k](...a) : ''; } catch (e) { return ''; } }; // revenus.js
const colExtra = (k, ...a) => { try { return window.CallItCollection && window.CallItCollection[k] ? window.CallItCollection[k](...a) : ''; } catch (e) { return ''; } };
// Nombre de cartes d'un set : celles de la base, qui compte aussi les cartes secrètes, numérotées au-delà du total officiel
let setSizes = null;
function setSize(si) {
  if (!setSizes || setSizes.n !== CARDS.length) { setSizes = { n: CARDS.length, m: new Map() }; for (const c of CARDS) setSizes.m.set(c.s, (setSizes.m.get(c.s) || 0) + 1); }
  return Math.max(setSizes.m.get(si) || 0, DB.sets[si].count || 0);
}
function viewCollection() {
  if (window.CallItColScreen) { const h = window.CallItColScreen.view(); if (h) return h; } // nouvel écran (collection-ecran.js)
  const items = collection.map(it => ({ it, c: BYKEY.get(it.key) })).filter(x => x.c);
  const head = `<div class="top"><h1 class="title">${G() ? 'Ma collection' : 'Portefeuille'}</h1></div>${colTabs('col')}${colExtra('tools')}`;

  if (!collection.length && mesScelles().length) return head + mySealedBlock() + `<div class="pad">${importBox()}</div>${tabs('collection')}`;
  if (!collection.length) {
    return head + `<div class="pad" style="margin-top:16px"><div class="panel stack"><b>Ta collection est vide</b><div class="sub">Cherche une carte, ouvre sa fiche, puis « Ajouter à ma collection ».</div><a class="btn primary" href="#/recherche">Chercher une carte</a></div>${importBox()}</div>${tabs('collection')}`;
  }
  const qty = items.reduce((s, x) => s + (x.it.qty || 1), 0);
  const nIll = new Set(items.map(x => x.c.i)).size, nLang = new Set(items.map(x => x.it.lang)).size;
  const state = it => [it.grader ? (it.grader + ' ' + (it.grade || '')).trim() : it.cond, it.rev ? 'reverse' : ''].filter(Boolean).join(' · ');
  if (!G()) {
    const p = portfolio();
    const rows = items.map(({ it, c }) => { const e = ownValue(it, c), n = it.qty || 1, pd = ownPaid(it); return { it, c, e, n, tot: e ? e.u * n : 0, g: e && pd != null ? (e.u - toUser(pd)) * n : null }; }).sort((a, b) => b.tot - a.tot);
    const under = r => (r.e && r.e.how === 'paye' ? 'au prix payé' : r.g != null ? (r.g >= 0 ? '+' : '') + ownMoney(r.g) : !r.e ? (r.it.grader ? 'à estimer' : 'pas de cote') : 'payé ?');
    return head + `<div class="pad" style="padding-top:12px"><div class="sub">${p.n} carte${p.n > 1 ? 's' : ''} · valeur estimée</div><div class="num" style="font-weight:700;font-size:var(--t-prix);letter-spacing:-.03em">${money(p.value)}</div>
    <div class="row" style="gap:18px;margin-top:4px"><div><div class="small">Payé</div><b class="num">${money(p.paid)}</b></div>${p.base ? `<div><div class="small">Plus-value</div><b class="num ${p.gain >= 0 ? 'gain' : 'loss'}">${gainTxt(p)}</b></div>` : ''}</div>
    ${p.noPaid ? `<div class="small" style="margin-top:6px">${p.noPaid > 1 ? p.noPaid + ' cartes sans prix payé : elles ne comptent pas dans la plus-value.' : '1 carte sans prix payé : elle ne compte pas dans la plus-value.'}</div>` : ''}
    ${p.graded ? `<div class="small" style="margin-top:6px">${p.graded > 1 ? p.graded + ' cartes gradées comptées au prix payé. Indique ton estimation sur leur fiche.' : '1 carte gradée comptée au prix payé. Indique ton estimation sur sa fiche.'}</div>` : ''}</div>
    ${revExtra('insurance', p)}
    ${colExtra('curve')}
    <div class="list" style="margin-top:14px">${rows.map(r => { const { it, c, e, n } = r; return `<a class="line" href="#/carte/${encodeURIComponent(c.key)}?lang=${encodeURIComponent(it.lang)}"><span class="thumb">${cimg(c, { lang: it.lang, it })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc([LANG[it.lang] ? LANG[it.lang].short : it.lang, state(it), setName(c.set), n > 1 ? n + ' ×' : ''].filter(Boolean).join(' · '))}</span></span><span class="px"><b class="num">${e ? ownMoney(e.u * n) : '—'}</b><span class="${r.g == null || e.how === 'paye' ? '' : r.g >= 0 ? 'gain' : 'loss'}" style="font-weight:600">${under(r)}</span></span></a>`; }).join('')}</div>
    ${mySealedBlock()}
    <div class="pad" style="margin-top:14px"><div class="note">${PKM
      ? F('Valeur estimée en {0} : cote {1} du jour, ajustée selon l’état et la langue de chaque carte. Ce sont des règles générales du marché, pas des ventes mesurées.', esc(userCur()), esc(SRC()))
      : F('Valeur estimée en {0} : cote {1}, ajustée selon l’état de chaque carte. C’est une règle générale du marché, pas des ventes mesurées.', esc(userCur()), esc(SRC()))}</div></div>${tabs('collection')}`;
  }
  // Galerie : regroupements
  const groups = new Map();
  const gk = ({ it, c }) => groupBy === 'ill' ? (ill(c) || 'Illustrateur inconnu') : groupBy === 'poke' ? (speciesName(c.dex) || cardName(c)) : groupBy === 'set' ? setName(c.set) : (LANG[it.lang] ? LANG[it.lang].name : it.lang);
  for (const x of items) { const k = gk(x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  // Avancement par set (les deux plus remplis). « 3 sur 237 » et « Les 234 manquantes » comptent les mêmes cartes : celles de la base.
  const bySet = new Map(); for (const { c } of items) { if (c.x) continue; if (!bySet.has(c.s)) bySet.set(c.s, new Set()); bySet.get(c.s).add(c.num); }
  const prog = [...bySet].map(([si, nums]) => ({ s: DB.sets[si], si, have: nums.size, total: setSize(si) })).sort((a, b) => b.have / b.total - a.have / a.total).slice(0, 2).map(x => {
    const missing = CARDS.filter(c => c.s === x.si && !bySet.get(x.si).has(c.num));
    const cost = missing.reduce((s, c) => s + (price(c) || 0), 0), unpriced = missing.filter(c => price(c) == null).length;
    const rest = x.have >= x.total ? 'Set complet !' : !missing.length ? '' : (missing.length > 1 ? F('Les {0} manquantes coûtent environ {1} à la cote {2}.', missing.length, eur(cost), esc(SRC())) : F('La carte manquante coûte environ {0} à la cote {1}.', eur(cost), esc(SRC()))) + (unpriced ? ' ' + (unpriced > 1 ? F('{0} n’ont pas de cote.', unpriced) : F('Une n’a pas de cote.')) : '');
    return `<a class="panel stack" style="gap:8px;text-decoration:none;margin-top:12px" href="#/recherche?set=${x.si}"><div class="between"><b style="font-size:var(--t-m)">${esc(setName(x.s))}</b><span class="sub">${x.have} sur ${x.total}</span></div><span class="bar"><span style="width:${Math.min(100, Math.round(x.have / x.total * 100))}%"></span></span>${rest ? `<span class="sub">${rest}</span>` : ''}</a>`;
  }).join('');
  const tabsG = [...(DB.ills.length ? [['ill', 'Illustrateurs']] : []), ...(PKM ? [['poke', 'Pokémon']] : []), ['set', 'Sets'], ['lang', 'Langues']];
  return head + `<div class="pad sub" style="margin-top:2px">${qty} carte${qty > 1 ? 's' : ''} · ${nIll} illustrateur${nIll > 1 ? 's' : ''} · ${nLang} langue${nLang > 1 ? 's' : ''}</div>
  <div class="pad chips scroll" style="margin-top:14px" role="tablist" aria-label="Ranger par">${tabsG.map(([k, l]) => `<button class="chip ${groupBy === k ? 'on' : ''}" role="tab" aria-selected="${groupBy === k}" data-act="group" data-v="${k}">${l}</button>`).join('')}</div>
  ${sorted.map(([k, xs]) => `<div class="sect between"><h2 class="h2">${esc(k)}</h2><span class="sub">${xs.length} carte${xs.length > 1 ? 's' : ''}</span></div><div class="grid">${xs.map(({ it, c }) => tile(c, { it, lang: it.lang, badge: LANG[it.lang] ? LANG[it.lang].short : it.lang, meta: [setName(c.set), state(it)].filter(Boolean).join(' · ') })).join('')}</div>`).join('')}
  ${mySealedBlock()}
  <div class="pad">${prog}${importBox()}</div>${tabs('collection')}`;
}
function importBox(mode) {
  // Importer depuis une autre appli et exporter en CSV (import-collection.js, 13/12/2026) ; la sauvegarde CallIt! (JSON) reste en dessous
  const imp = !!window.CallItImport, apps = ['Collectr', 'Dex', 'PriceCharting', 'Cardmarket', 'TCGplayer', 'Ton tableur'];
  if (mode === 'vide' && imp) return `<div class="panel stack ib-vide" style="margin-top:12px"><b style="font-size:var(--t-m)">Tu viens d’une autre appli ?</b><div class="sub">Récupère ta collection en une fois, avec un fichier Excel ou CSV, ou le lien de ta collection PriceCharting.</div><div class="ib-apps">${apps.map(a => `<a href="#/importer" data-act="import-nouveau" data-appli="${esc(a)}">${esc(tr(a))}</a>`).join('')}</div><div class="row" style="flex-wrap:wrap"><a class="btn small" href="#/importer" data-act="import-nouveau">Importer ma collection</a></div></div>`;
  return `<div style="margin-top:12px;border:1.5px dashed var(--field-line);border-radius:16px;padding:12px 14px" class="stack"><b style="font-size:var(--t-m)">${imp ? 'Importer ou exporter' : 'Sauvegarder ou importer'}</b>${imp ? `<div class="sub">Récupère ta collection d’une autre appli (Collectr, Dex, PriceCharting, Cardmarket, Excel…), ou repars avec la tienne en CSV.</div><div class="row" style="flex-wrap:wrap"><a class="btn small" href="#/importer" data-act="import-nouveau">Importer depuis une autre appli</a><button class="btn small" data-act="export-csv">Exporter en Excel (CSV)</button></div>${CallItImport.listeImports()}<div class="small ib-sauve">Sauvegarde CallIt! : <button class="lien" data-act="export">Exporter</button> · <label class="lien">Importer<input type="file" accept="application/json,.json" data-act="import" class="sr"></label></div>` : `<div class="sub">Garde une copie de ta collection dans un fichier, ou importe une sauvegarde CallIt!.</div><div class="row" style="flex-wrap:wrap"><button class="btn small" data-act="export">Exporter ma collection</button><label class="btn small">Importer une sauvegarde<input type="file" accept="application/json,.json" data-act="import" class="sr"></label></div>`}</div>`;
}

/* Réglages (06/12/2026, Jérémie : « très fade », « un peu fouillis ») : rangés par usage, chaque ligne avec son picto en couleur
   (mêmes pastilles que « Mon profil » du menu). Plus de doublons : nombre de cartes et valeur (Mon profil), Mes préférés (Mon profil),
   Signaler, testeur et guides (menu ☰). On y vient par la roue de Mon profil : la flèche y ramène. */
const RG = {
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  tiles: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a3.2 3.2 0 1 0 0 5.6M8 11h5M8 13.2h5"/>',
  talk: '<path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z"/><path d="M8.5 10.5h7"/>',
  langs: '<rect x="3" y="4" width="11" height="14" rx="2"/><rect x="10" y="7" width="11" height="13" rx="2" fill="var(--surface)"/>',
  name: '<path d="M4 20l5.5-15h1L16 20M6.2 14.5h7.6"/><path d="M17.5 9.5h3M19 8v3"/>',
  star: '<path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  up: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>',
  bin: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'
};
const rgIc = (c, p) => `<span class="rg-ic" style="--c:${c}" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
const rgChev = `<svg class="rg-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
// Une ligne : picto, titre (+ petite ligne), et à droite le choix (liste, boutons, interrupteur ou flèche)
const rgRow = (ic, c, t, sub, right, tag = 'div', attrs = '') => `<${tag} class="setrow rg-row"${attrs}>${rgIc(c, ic)}<span class="rg-t"><b>${t}</b>${sub ? `<span class="small">${sub}</span>` : ''}</span>${right}</${tag}>`;
const rgSec = (t, body) => `<section class="rg-sec"><h2 class="rg-h">${t}</h2><div class="panel rg-panel">${body}</div></section>`;
function viewSettings() {
  const cur = userCur(), curs = [...new Set(COUNTRIES.map(c => c[2]))], ctry = COUNTRY[S.country] || COUNTRY.FR;
  const face = FACES.find(f => f[0] === curFace()) || FACES[0];
  const faces = [['galerie', 'Galerie', '#0a7a44'], ['marche', 'Marché', '#3a6ea5'], ['joueur', 'Joueur', '#7a3a44']].filter(f => !SPORT_ON || f[0] !== 'joueur');
  const seg = (act, list, on) => `<div class="face" role="group">${list.map(([k, l]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${on(k)}">${l}</button>`).join('')}</div>`;
  const nbLangs = LANGS.length - S.excluded.length;
  // 11/12/2026 : un seul affichage (Jérémie : « Je comprends même plus c'est quoi la différence entre les deux vues »)
  const affichage = ''
    + rgRow(RG.moon, '#4b4f9e', 'Thème', '', seg('theme', [['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']], k => S.theme === k))
    + rgRow(RG.tiles, '#c58a12', 'Tout CallIt! sur l’accueil', 'Les fonctions en tuiles sous la recherche', `<span class="sw"><input type="checkbox" data-act="tuilessw"${tuilesOn() ? ' checked' : ''}><i></i></span>`, 'label');
  const jeux = `<div class="rg-jeux">${myGamesPanel().replace(/^<div class="pad">|<\/div>$/g, '')}</div>`;
  const pays = rgRow(RG.talk, '#3a6ea5', 'Langue de l’appli', '', uiLangSel(), 'label')
    + rgRow(RG.pin, '#0a7a44', 'Pays', '', `<select data-act="set" data-k="country" aria-label="Pays">${COUNTRIES.slice().sort((a, b) => tr(a[1]).localeCompare(tr(b[1]), UI)).map(([c, n]) => `<option value="${c}" ${S.country === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`, 'label')
    + rgRow(RG.coin, '#a87412', 'Devise des prix', cur === 'EUR' ? '' : `1 € = ${rate(cur) ? rate(cur).toLocaleString(LOCALE, { maximumFractionDigits: 4 }) + ' ' + cur : '?'} · ${RATES.approx ? 'taux approximatif' : 'taux BCE du ' + fdate(RATES.date)}`,
      `<select data-act="set" data-k="currency" aria-label="Devise des prix"><option value="auto" ${S.currency === 'auto' ? 'selected' : ''}>${F('Selon le pays ({0})', ctry.cur)}</option>${curs.map(c => `<option value="${c}" ${S.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select>`, 'label');
  const cartes = rgRow(RG.langs, '#7a3a44', 'Langues des cartes', S.excluded.length ? esc(andList(langNames(LANGS.map(l => l[0]).filter(c => !S.excluded.includes(c))))) : 'Toutes affichées', `<span class="rg-val">${nbLangs}</span>${rgChev}`, 'a', ' href="#/langues"')
    + rgRow(RG.name, '#3a6ea5', 'Noms des cartes en', '', `<select data-act="set" data-k="nameLang" aria-label="Noms des cartes en">${LANGS.map(([c, n]) => `<option value="${c}" ${S.nameLang === c ? 'selected' : ''}>${n}</option>`).join('')}</select>`, 'label')
    + rgRow(RG.star, '#0a7a44', 'État minimum', '', `<select data-act="set" data-k="minCond" aria-label="État minimum">${CONDS.map(([c, n]) => `<option value="${c}" ${S.minCond === c ? 'selected' : ''}>${n}${c === 'PO' ? '' : ' et mieux'}</option>`).join('')}</select>`, 'label');
  const donnees = (window.CallItImport ? rgRow(RG.up, '#a15c00', 'Importer depuis une autre appli', 'Collectr, Dex, PriceCharting, Excel…', rgChev, 'a', ' href="#/importer"') + rgRow(RG.dl, '#0a7a44', 'Exporter en Excel (CSV)', 'Pour une autre appli ou ton tableur', rgChev, 'button', ' data-act="export-csv"') : '')
    + rgRow(RG.dl, '#0a7a44', 'Exporter ma collection', 'Une copie dans un fichier', rgChev, 'button', ' data-act="export"')
    + rgRow(RG.up, '#3a6ea5', 'Importer une sauvegarde', 'Un fichier CallIt!', `${rgChev}<input type="file" accept="application/json,.json" data-act="import" class="sr">`, 'label')
    + rgRow(RG.bin, '#b4232a', '<span class="rg-red">Tout effacer</span>', 'Collection et réglages de cet appareil', rgChev, 'button', ' data-act="wipe"');
  return `<div class="top top-start">${backBtn('#/salles/moi')}<h1 class="title">Réglages</h1></div>
  <div class="rg">
  <section class="rg-sec"><h2 class="rg-h">Compte</h2></section>
  ${accountPanel()}
  ${window.CallItCredits ? CallItCredits.bloc() : ''}
  ${pushRow()}
  <div class="rg-cols"><div>${rgSec('Affichage', affichage)}${rgSec('Mes jeux', jeux)}</div>
  <div>${rgSec('Langue et pays', pays)}${rgSec('Cartes', cartes)}${rgSec('Mes données', donnees)}</div></div>
  <div class="pad small rg-pied">${PKM ? `Données des cartes : TCGdex (fiches et images) et guide de prix public Cardmarket du ${fdate(priceDate())}. ${CARDS.length.toLocaleString(LOCALE)} cartes. CallIt! n'est pas affilié à Nintendo, The Pokémon Company ni Cardmarket.` : `${esc(tr(DB.credits || ''))} ${DB.priceSource === 'Cardmarket' ? 'Prix : guide de prix public Cardmarket du ' + fdate(priceDate()) + '.' : ''} ${F('{0} cartes.', CARDS.length.toLocaleString(LOCALE))} CallIt! n'est affilié à aucun éditeur de jeu ni à Cardmarket.`}</div>
  </div>${tabs('reglages')}`;
}
function viewLangs() {
  const ex = excluded();
  const counts = {}; for (const c of CARDS) for (const l of c.langs) counts[l] = (counts[l] || 0) + 1;
  const L = PKM ? LANGS : LANGS.filter(([c]) => counts[c]); // autres jeux : pas de langue à 0 carte (24/12/2026)
  const langRow = ([c, n]) => { const off = ex.has(c); const note = c === S.nameLang ? 'Langue des noms' : c === 'it' && S.country === 'IT' ? 'Ton pays' : ASIA.has(c) ? ASIA_NOTE : ''; return `<div class="setrow"><div><div style="font-weight:600;font-size:var(--t-m)">${n}</div><div class="small">${note ? note + ' · ' : ''}${(counts[c] || 0).toLocaleString(LOCALE)} ${counts[c] > 1 ? 'cartes' : 'carte'}</div></div><button class="pmbtn${off ? ' add' : ''}" data-act="lang" data-v="${c}" aria-label="${esc(F(off ? 'Ajouter {0}' : 'Retirer {0}', tr(n)))}">${off ? '+' : '−'}</button></div>`; };
  return `<div class="top top-start">${backBtn()}<h1 class="title">Langues des cartes</h1></div>
  <div class="sect small" style="font-weight:600;padding-top:16px">${F('Mes langues ({0})', L.filter(([c]) => !ex.has(c)).length)}</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => !ex.has(c)).map(langRow).join('')}</div></div>
  ${L.some(([c]) => ex.has(c)) ? `<div class="sect small" style="font-weight:600">Ajouter une langue</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => ex.has(c)).map(langRow).join('')}
  ${PKM ? '<div class="setrow"><div><div style="font-weight:600;font-size:var(--t-m);color:var(--muted2)">Néerlandais, polonais</div><div class="small">Pas encore de cartes dans ces langues</div></div></div>' : ''}</div></div>` : ''}
  <div class="sect small" style="font-weight:600">Où appliquer l'exclusion</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">
   <label class="setrow"><span style="font-size:var(--t-m);font-weight:600">Recherche et Galerie</span><input type="checkbox" data-act="exclsearch" ${S.exclSearch ? 'checked' : ''}></label></div>
  <div class="note stack" style="margin-top:14px;gap:6px"><span>Les autres langues sont masquées des résultats. Elles restent consultables à tout moment avec « voir ».</span><span>Pour une exception, ouvre la fiche de la carte : « Toutes les langues me vont ».</span></div></div>${tabs('reglages')}`;
}

/* ---------- Formulaire d'ajout / modification ---------- */
// Ajout en un toucher (17/12/2026, test avec 6 profils : la fenêtre de 11 champs arrêtait le nouveau venu). L'exemplaire
// le plus courant : langue préférée, Near Mint, brute, un exemplaire, aujourd'hui. « Modifier » ouvre la fenêtre complète.
function quickAdd(key, surPlace) {
  const c = BYKEY.get(key); if (!c) return;
  collection.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key, lang: prefLang(c), cond: 'NM', rev: false, grader: '', grade: '', val: null, paid: null, cur: userCur(), qty: 1, date: new Date().toISOString().slice(0, 10), note: '' });
  saveCol(); recordHistory(); if (!surPlace) { toast('Ajoutée à ta collection'); render(); } // sur la fiche, le bouton le dit déjà
}
function openItemSheet(key, id, pre) { // pre : { lang, cond } proposés (ex. depuis l'analyse de la carte)
  const c = BYKEY.get(key); const it = id ? collection.find(x => x.id === id) : null; if (!c) return;
  const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
  const others = LANGS.map(l => l[0]).filter(l => !langs.includes(l) && (c.set.reg === 'en' ? !ASIA.has(l) : ASIA.has(l)));
  const defLang = it ? it.lang : pre && pre.lang && LANG[pre.lang] ? pre.lang : prefLang(c);
  const hasRev = PKM && !!quoteHolo(c); // la carte existe aussi en reverse ou en holo, avec sa propre cote
  // Un montant déjà saisi (dans la devise du moment) est montré dans la devise affichée aujourd'hui
  const shown = v => (v == null ? '' : String(saisi(v, it.cur)).replace('.', ','));
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b style="font-size:var(--t-l)">${esc(cardName(c))}</b><span class="sub">${esc(setName(c.set))} · ${esc(numLabel(c))}</span></div>
  ${colExtra('photoField', it, c)}
  ${it && ctrLigne(it) ? `<div class="small ctr-garde"><b>${esc(F('Centrage'))}</b> ${esc(ctrLigne(it))}${it.ctr.d ? ` <span class="sub">(${esc(new Date(it.ctr.d + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }))})</span>` : ''}</div>` : ''}${it && it.ctr ? `<div class="ctr-garde-vue" data-ctrvue="${esc(it.id)}"></div>` : ''}
  <label class="field">Langue de mon exemplaire<select name="lang">${langs.map(l => `<option value="${l}" ${l === defLang ? 'selected' : ''}>${LANG[l].name}</option>`).join('')}${others.length ? `<optgroup label="Autres langues">${others.map(l => `<option value="${l}" ${l === defLang ? 'selected' : ''}>${LANG[l].name}</option>`).join('')}</optgroup>` : ''}</select></label>
  <div class="row"><label class="field" style="flex:1">Brute ou gradée<select name="grader"><option value="">Brute</option>${GRADERS.map(g => `<option ${it && it.grader === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label><label class="field" style="flex:1" data-show="graded">Note<input name="grade" inputmode="decimal" placeholder="ex. 9" value="${esc(it ? it.grade || '' : '')}"></label></div>
  <div class="row" data-show="raw"><label class="field" style="flex:1">État<select name="cond">${CONDS.map(([k, n]) => `<option value="${k}" ${(it ? it.cond : pre && pre.cond || 'NM') === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="linkbtn small" data-sc="guide" style="align-self:flex-start;margin-top:4px">Comment estimer l’état ?</button></label>${hasRev ? `<label class="field" style="flex:1">Version<select name="rev"><option value="">Normale</option><option value="1" ${it && it.rev ? 'selected' : ''}>Reverse ou holo</option></select></label>` : ''}</div>
  <label class="field" data-show="graded">${esc(F('Mon estimation ({0}, facultatif)', userCur()))}<input name="val" inputmode="decimal" placeholder="ex. 250" value="${it ? shown(it.val) : ''}"></label>
  <div class="row"><label class="field" style="flex:1">Prix payé (${esc(userCur())})<input name="paid" inputmode="decimal" placeholder="ex. 3,40" value="${it ? shown(it.paid) : ''}"></label><label class="field" style="width:96px">Quantité<input name="qty" type="number" min="1" max="999" value="${it ? it.qty || 1 : 1}"></label></div>
  <label class="field">Date d'achat<input name="date" type="date" value="${esc(it ? it.date || '' : new Date().toISOString().slice(0, 10))}"></label>
  <label class="field">Note (facultatif)<input name="note" maxlength="140" value="${esc(it ? it.note || '' : '')}" placeholder="ex. achetée à Rome, Sccards"></label>
  ${colExtra('sellFields', it)}
  <div class="note" data-est></div>
  <div class="btns">${it ? '<button class="btn" value="delete">Retirer</button>' + colExtra('soldBtn') : '<button class="btn" value="cancel">Annuler</button>'}<button class="btn primary" value="ok">${it ? 'Enregistrer' : 'Ajouter'}</button></div></form>`;
  document.body.appendChild(d);
  { const bx = d.querySelector('[data-ctrvue]'); if (bx && it) ctrVueRemplir(bx, it); }
  const f = d.querySelector('form'), est = f.querySelector('[data-est]');
  const num = el => { const x = parseFloat(String(el.value).replace(/\s/g, '').replace(',', '.')); return isNaN(x) ? null : x; };
  // L'exemplaire tel que le formulaire le décrit en ce moment
  const draft = () => Object.assign({ lang: f.lang.value, cond: f.cond.value, rev: hasRev ? f.rev.value === '1' : !!(it && it.rev), grader: f.grader.value || '', grade: f.grader.value ? f.grade.value.trim() : '', val: f.grader.value ? num(f.val) : null, paid: num(f.paid), cur: userCur() }, f.sell ? { sell: f.sell.checked, goal: f.sell.checked ? num(f.goal) : null } : {});
  const pctK = k => '\u00a0' + (k > 1 ? '+' : '−') + Math.round(Math.abs(k - 1) * 100) + '\u00a0%'; // espaces insécables : « Excellent −15 % » ne se coupe pas
  // Ce que vaut CET exemplaire, avec le détail du calcul : la cote, puis l'écart dû à l'état et à la langue
  function sync() {
    const x = draft(), g = !!x.grader, e = ownValue(x, c);
    f.querySelectorAll('[data-show="graded"]').forEach(el => { el.style.display = g ? '' : 'none'; });
    f.querySelectorAll('[data-show="raw"]').forEach(el => { el.style.display = g ? 'none' : ''; });
    let html;
    if (g) {
      const q = ((PKM ? cardName(c, 'en') || cardName(c) : c.n.en || cardName(c)) + ' ' + (PKM ? numLabel(c) : c.num) + ' ' + (x.grader === 'Autre' ? '' : x.grader) + ' ' + x.grade).replace(/\s+/g, ' ').trim();
      html = (x.val > 0 ? '' : esc(F('Sans estimation de ta part, une carte gradée compte au prix payé.')) + ' ') + (l => `<a href="${esc(l.url)}" target="_blank" rel="noopener sponsored">${esc(F('Voir les ventes terminées sur eBay'))}</a> <span class="small">(${esc(linkTag(l))})</span>`)(ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`));
    } else if (!e) html = esc(F('Pas de cote pour cette carte : elle ne compte pas dans la valeur de ta collection.'));
    else if (e.how === 'cote') html = F('Valeur de mon exemplaire : {0}, la cote {1}.', `<b class="num">${ownMoney(e.u)}</b>`, esc(SRC()));
    else html = F('Estimation de mon exemplaire : {0}', `<b class="num">${ownMoney(e.u)}</b>`) + `<div class="small" style="margin-top:4px">${[F('Cote {0}', eurC(e.base)) + (e.holo ? ' (' + esc(F('reverse ou holo')) + ')' : ''), e.ck !== 1 ? esc((CONDS.find(k => k[0] === x.cond) || ['', x.cond])[1]) + pctK(e.ck) : '', e.lk !== 1 ? esc(tr(LANG[x.lang] ? LANG[x.lang].name : x.lang)) + pctK(e.lk) : ''].filter(Boolean).join(' · ')}</div>`;
    est.innerHTML = html;
    colExtra('sellSync', f, x, c); // « À revendre » : ce qu'il resterait au prix visé
  }
  f.addEventListener('change', sync); [f.val, f.paid, f.goal].forEach(el => el && el.addEventListener('input', sync)); sync();
  // « Créer une annonce » : ce qui vient d'être saisi est gardé, la fenêtre se ferme, puis l'annonce s'ouvre
  f.addEventListener('click', e => { const a = e.target.closest('a[href^="#/vendre/"]'); if (!a) return; e.preventDefault(); const h = a.getAttribute('href'); d.close('ok'); location.hash = h; });
  d.addEventListener('close', () => {
    const v = d.returnValue;
    if (v === 'ok') {
      const rec = Object.assign({ id: it ? it.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key }, draft(), { qty: Math.max(1, parseInt(f.qty.value, 10) || 1), date: f.date.value, note: f.note.value.trim() });
      if (it) Object.assign(it, rec); else collection.push(rec);
      saveCol(); recordHistory(); toast(it ? 'Modifié' : 'Ajoutée à ta collection'); render();
    } else if (v === 'sold' && it) { colExtra('soldOpen', it.id);
    } else if (v === 'delete' && it) {
      collection = collection.filter(x => x !== it); markDeleted(it.id, 'card'); ctrDbDel(it.id).catch(() => {}); saveCol(); toast('Retirée de ta collection'); render();
    }
    d.remove();
  });
  d.showModal();
}
function openCondSheet() {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">État minimum</b>${CONDS.map(([k, n]) => `<button class="btn ${S.minCond === k ? 'primary' : ''}" value="${k}">${n}${k === 'PO' ? '' : ' et mieux'}</button>`).join('')}
  <div class="note">L'état choisi sert aux liens Cardmarket. Ta collection, elle, montre toutes tes cartes.</div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { if (COND_RANK[d.returnValue] != null) { S.minCond = d.returnValue; saveS(); render(); } d.remove(); });
  d.showModal();
}

/* Petit bouton « Signaler un problème » toujours en bas à droite (Jérémie, 30/11/2026) : il ouvre la même fenêtre que Réglages.
   Caché dans la bulle Android et pendant la fenêtre elle-même. Caché aussi là où il recouvrait un réglage (Jérémie, 07/12/2026) :
   Scanner (une carte, un album), Caler la carte, le centrage et le Live. « Signaler un problème » reste dans Réglages.
   Caché dans la salle 3D (11/12/2026) : il cachait des boutons de la salle, qui a déjà « Donner mon avis ».
   Caché sur « Annoncer mon live » (14/12/2026) : il recouvrait « Publier mon live ».
   17/12/2026 (Jérémie : « toujours présente, on peut la laisser être déplacée ») : elle est sur tous les écrans et se déplace
   au doigt. Lâchée, elle se range contre le bord le plus proche ; sa place est gardée sur l'appareil (callit.v1.fabPos). */
(function signalerFlottant() {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fb-fab'; b.dataset.act = 'feedback';
  const lab = () => tr('Signaler un problème');
  const maj = () => { b.hidden = /^#\/?(bulle|signaler)/.test(location.hash); b.setAttribute('aria-label', lab()); b.title = lab(); b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-1.5 3.5L16 11H5"/></svg><span>' + esc(lab()) + '</span>'; placer(); };
  // Place : côté (g ou d) et hauteur en part de l'écran ; rien d'enregistré = la place d'origine (CSS)
  let pos = load('fabPos', null);
  const marge = () => innerWidth >= 700 ? 20 : 12;
  function placer() {
    if (!pos || b.hidden) { if (!pos) { b.style.left = b.style.top = b.style.right = b.style.bottom = ''; } return; }
    const h = b.offsetHeight || 38, y = Math.max(marge() + 56, Math.min(innerHeight - h - marge(), pos.y * innerHeight));
    b.style.bottom = 'auto'; b.style.top = y + 'px';
    if (pos.c === 'g') { b.style.left = marge() + 'px'; b.style.right = 'auto'; } else { b.style.right = marge() + 'px'; b.style.left = 'auto'; }
  }
  let d = null, bouge = false;
  b.addEventListener('pointerdown', e => { if (e.button) return; const r = b.getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height }; bouge = false; try { b.setPointerCapture(e.pointerId); } catch (x) {} });
  b.addEventListener('pointermove', e => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!bouge && Math.hypot(dx, dy) < 8) return;
    if (!bouge) { bouge = true; b.classList.add('glisse'); }
    b.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const fin = e => {
    if (!d) return; const dd = d; d = null; if (!bouge) return;
    const dx = e.clientX - dd.x, dy = e.clientY - dd.y, cx = dd.l + dx + dd.w / 2, top = Math.max(marge() + 56, Math.min(innerHeight - dd.h - marge(), dd.t + dy));
    const avant = { l: dd.l + dx, t: dd.t + dy };
    pos = { c: cx < innerWidth / 2 ? 'g' : 'd', y: top / innerHeight }; save('fabPos', pos);
    b.classList.remove('glisse'); b.style.transform = ''; placer();
    // Elle glisse jusqu'au bord depuis l'endroit où on l'a lâchée
    const r = b.getBoundingClientRect();
    if (b.animate && !calmMotion()) b.animate([{ transform: `translate(${avant.l - r.left}px, ${avant.t - r.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
  // Après un déplacement, le toucher n'ouvre pas la fenêtre
  b.addEventListener('click', e => { if (bouge) { bouge = false; e.preventDefault(); e.stopPropagation(); } }, true);
  const pose = () => { if (!document.body.contains(b)) document.body.appendChild(b); maj(); };
  if (document.body) pose(); else document.addEventListener('DOMContentLoaded', pose);
  window.addEventListener('hashchange', maj); window.addEventListener('resize', placer);
})();
/* Signaler un bug ou proposer une amélioration : un texte et une capture, envoyés à l'équipe (table « retours » en écriture seule) */
function shrinkShot(file) {
  return new Promise((ok, ko) => {
    const txt = typeof file === 'string', im = new Image(), u = txt ? file : URL.createObjectURL(file); // file : un fichier, ou une image data:
    im.onload = () => {
      if (!txt) URL.revokeObjectURL(u);
      let out = '';
      for (const [max, q] of [[1400, .75], [1000, .65], [700, .6]]) {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        out = cv.toDataURL('image/jpeg', q); if (out.length < 450000) break;
      }
      ok(out.length < 580000 ? out : '');
    };
    im.onerror = () => { if (!txt) URL.revokeObjectURL(u); ko(new Error('image')); };
    im.src = u;
  });
}
function openFeedback() {
  const d = document.createElement('dialog'); d.className = 'sheet';
  let kind = 'bug', shot = '';
  const draw = () => {
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Signaler un bug ou proposer une idée')}</b>
    <div class="face" role="group" style="align-self:flex-start">${[['bug', 'Un bug'], ['idee', 'Une idée']].map(([k, l]) => `<button type="button" data-fk="${k}" aria-pressed="${kind === k}">${tr(l)}</button>`).join('')}</div>
    <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${tr(kind === 'bug' ? 'Que s’est-il passé ?' : 'Ton idée')}</b><textarea name="t" class="fld" rows="5" maxlength="3000" required placeholder="${esc(tr(kind === 'bug' ? 'Ce que tu faisais, ce qui ne marche pas…' : 'Ce que tu aimerais trouver dans CallIt!…'))}"></textarea></label>
    <div class="row" style="flex-wrap:wrap">${shot ? `<img src="${shot}" alt="" class="fb-shot"><button type="button" class="btn small" data-fk="noshot">${tr('Retirer la capture')}</button>` : `<label class="btn small">${icon('camera', 16)} ${tr('Ajouter une capture d’écran')}<input type="file" accept="image/*" class="sr" data-fk="shot"></label>`}</div>
    <div class="small">${tr('Ne mets pas d’informations personnelles. Ta collection n’est pas envoyée.')}</div>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Envoyer')}</button></div></form>`;
  };
  draw(); document.body.appendChild(d);
  let text = '';
  d.addEventListener('input', e => { if (e.target.name === 't') text = e.target.value; });
  d.addEventListener('click', e => {
    const b = e.target.closest('button[data-fk]'); if (!b) return;
    if (b.dataset.fk === 'noshot') shot = ''; else kind = b.dataset.fk;
    draw(); d.querySelector('textarea').value = text;
  });
  d.addEventListener('change', async e => {
    if (e.target.dataset.fk !== 'shot' || !e.target.files[0]) return;
    try { shot = await shrinkShot(e.target.files[0]); } catch (er) { shot = ''; }
    if (!shot) toast(tr('Image illisible ou trop lourde'));
    draw(); d.querySelector('textarea').value = text;
  });
  d.addEventListener('close', async () => {
    const t = text.trim(); d.remove();
    if (d.returnValue !== 'ok' || !t) return;
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      const { error } = await c.from('retours').insert({ kind, texte: t.slice(0, 3000), capture: shot || null, page: location.hash.slice(0, 200), langue: UI, appareil: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      toast(tr('Merci, c’est bien reçu !'));
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  });
  d.showModal(); d.querySelector('textarea').focus();
}
/* « Envoyer ce scan à CallIt! » (30/11/2026, demandé par Jérémie) : quand le scan ne reconnaît pas la carte (ou pas la bonne),
   la personne peut, si elle le veut, nous envoyer la photo du recto et ce que le scanner a lu, pour qu'on corrige la
   reconnaissance. Rien ne part sans son geste. Table « retours » (kind « bug », texte commençant par « Scan pas reconnu »). */
const itVert = t => esc(t).replace(/CallIt!/g, '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>'); // « It! » toujours en vert
const scanEnvoiBtn = () => `<button type="button" class="linkbtn small scan-envoi" data-act="scanenvoi">${itVert(tr('Carte pas reconnue ? Aide-nous à comprendre pourquoi : envoie ce scan à CallIt!'))}</button>`;
function openEnvoiScan() {
  const st = scanState; if (!st) return;
  const photo = st.photo || (CTR.side === 'recto' ? CTR.img : (CTR.faces.recto || {}).img) || '';
  const choisie = st.reste && CTR.key && BYKEY.get(CTR.key);
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(tr('Aide-nous à comprendre pourquoi'))}</b>
    ${photo ? `<img src="${esc(photo)}" alt="" class="fb-shot">` : ''}
    <div class="small">${esc(tr('On regardera pourquoi la carte n’a pas été reconnue, pour corriger le scanner. On reçoit la photo et ce que l’appli a lu (et ton compte, si tu en utilises un), jamais ta collection.'))}</div>
    <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${esc(tr('C’est quelle carte ? (facultatif)'))}</b><input name="t" class="fld" maxlength="200" placeholder="${esc(tr('Nom, set, numéro…'))}" value="${choisie ? esc(cardName(choisie) + ' · ' + setName(choisie.set) + ' · ' + numLabel(choisie)) : ''}"></label>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(tr('Annuler'))}</button><button class="btn primary" value="ok">${esc(tr('Envoyer à CallIt!'))}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', async () => {
    const t = (d.querySelector('input[name=t]').value || '').trim(); d.remove();
    if (d.returnValue !== 'ok') return;
    let shot = '';
    try { if (photo) shot = await shrinkShot(photo); } catch (er) { shot = ''; }
    const keys = (st.results || []).slice(0, 8).map(c => c.key).join(', ');
    const texte = ['Scan pas reconnu', 'Résultat : ' + (st.status === 'erreur' ? 'erreur' : st.sure ? 'reconnue' : (st.results || []).length ? 'pas sûre' : 'rien'), 'Lecture : ' + (st.via || 'texte'),
      keys ? 'Proposées : ' + keys : '', choisie ? 'Choisie : ' + choisie.key : '', t ? 'Selon la personne : ' + t : '', st.iaNone ? 'IA : ' + st.iaNone : '', st.iaErr ? 'Erreur IA : ' + st.iaErr : '',
      'Texte lu : ' + (st.text || '—')].filter(Boolean).join('\n');
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      const { error } = await c.from('retours').insert({ kind: 'bug', texte: texte.slice(0, 3000), capture: shot || null, page: location.hash.slice(0, 200), langue: UI, appareil: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      scanReleve('envoye', [], st.via);
      toast(tr('Merci, c’est bien reçu !'));
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  });
  d.showModal();
}
/* Donner mon avis sur l'Analyse complète (28/11/2026, idée de Jérémie) : juste, trop sévère ou pas assez, et ce que l'IA
   n'a pas vu alors que ça se voit sur la photo. Envoyé dans « retours » (kind « bug », texte commençant par « Avis analyse »),
   avec la photo de la face affichée et le résultat, pour corriger l'IA. */
function ctrAvis() {
  const d = document.createElement('dialog'); d.className = 'sheet';
  let juge = '', text = '';
  const draw = () => {
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Ton avis sur l’analyse')}</b>
    <div class="face" role="group" style="align-self:flex-start;flex-wrap:wrap">${[['juste', 'Juste'], ['severe', 'Trop sévère'], ['gentille', 'Pas assez sévère']].map(([k, l]) => `<button type="button" data-av="${k}" aria-pressed="${juge === k}">${tr(l)}</button>`).join('')}</div>
    <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${tr('Ce que l’analyse n’a pas vu')}</b><textarea name="t" class="fld" rows="4" maxlength="2000" placeholder="${esc(tr('Un pli, un point blanc, une tache… et où sur la carte'))}"></textarea></label>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Envoyer')}</button></div></form>`;
    d.querySelector('textarea').value = text;
  };
  draw(); document.body.appendChild(d);
  d.addEventListener('input', e => { if (e.target.name === 't') text = e.target.value; });
  d.addEventListener('click', e => { const b = e.target.closest('button[data-av]'); if (b) { juge = b.dataset.av; draw(); } });
  d.addEventListener('close', async () => {
    const t = text.trim(); d.remove();
    if (d.returnValue !== 'ok' || (!t && !juge)) return;
    const N = ctrNote(), c0 = CTR.key && BYKEY.get(CTR.key);
    const res = [`Avis analyse : ${{ juste: 'juste', severe: 'trop sévère', gentille: 'pas assez sévère' }[juge] || '-'}`, t,
      `Carte : ${c0 ? `${cardName(c0, 'fr')} (${CTR.key})` : CTR.key || '?'}${CTR.link ? ' · ' + CTR.link.url : ''}`,
      `Résultat : PSA ${N.lo}-${N.hi}, ${N.cond || '?'}, ${N.rows.map(r => `${r[1]} ${r[2] ?? '-'}`).join(', ')}${N.corr ? ` · corrigée par la personne, appli : PSA ${N.corr.lo}-${N.corr.hi}` : ''}`].filter(Boolean).join('\n');
    let shot = '';
    try { if (CTR.img) shot = await shrinkShot(await (await fetch(CTR.img)).blob()); } catch (er) { shot = ''; }
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      const { error } = await c.from('retours').insert({ kind: 'bug', texte: res.slice(0, 3000), capture: shot || null, page: '#/centrage avis', langue: UI, appareil: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      toast(tr('Merci, c’est bien reçu !'));
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  });
  d.showModal();
}
/* « Mes analyses » (29/11/2026) : les analyses partagées gardées dans le compte (les 50 dernières ; Pro sans limite quand
   l'abonnement existera), avec le nombre d'avis des visiteurs. Sans compte : celles de cet appareil, effacées après 7 jours.
   Liste lue sur le serveur (cloudflare/comptes.js) une fois par minute au plus. */
let MESA = null, mesaT = 0, mesaBusy = false, mesaErr = false;
function mesaCharger() {
  if (mesaBusy || (MESA && Date.now() - mesaT < 60e3)) return Promise.resolve(); mesaBusy = true;
  return jetonCompte().then(j => j ? fetch(SHARE_API + '/api/compte/analyses', { headers: { authorization: 'Bearer ' + j }, cache: 'no-store' }) : null)
    .then(r => r && r.ok ? r.json() : Promise.reject(r ? r.status : 0))
    .then(o => { MESA = o; mesaT = Date.now(); mesaErr = false; }).catch(() => { mesaErr = true; })
    .finally(() => { mesaBusy = false; if (location.hash.startsWith('#/analyses')) render(); });
}
const avisVus = () => load('avisVus', {}) || {};
/* « Mon œil de grader » (étape 2c) : rang et points de participation (cloudflare/points.js), classement du mois. */
const RANGS_NOMS = ['Débutant', 'Apprenti', 'Œil de lynx', 'Œil d’or', 'Loupe d’argent', 'Loupe d’or', 'Fin connaisseur', 'Maître Grader', 'Empereur du Grade', 'Dark Grader'];
const RANGS_PTS = [0, 10, 30, 60, 120, 250, 500, 1000, 2000, 4000]; // mêmes seuils que cloudflare/points.js
const BADGES = new Map(); // un badge dessiné une fois par rang et par taille (le Dark Grader pèse lourd)
const badgeRang = (r, size, sansNom) => { if (!window.CallItBadge) return `<span class="mesa-rg r${r}" aria-hidden="true"></span>`; const k = r + '-' + size + (sansNom ? 'n' : '');
  if (!BADGES.has(k)) { // sans ailes (rangs 1 à 5), on recadre sur le pin's pour qu'il ne soit pas tout petit ; size = hauteur voulue
    const vb = r < 5 ? [-8, -50, 176, 206] : [-72, -56, 304, 218];
    BADGES.set(k, CallItBadge.svg(r, 100, undefined, undefined, sansNom ? false : undefined).replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="${vb.join(' ')}" width="${Math.round(size * vb[2] / vb[3])}" height="${size}"`)); }
  return `<span class="mesa-bdg" aria-hidden="true">${BADGES.get(k)}</span>`; };
function mesRangs(cur) { // planche des 10 rangs, le sien en avant
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Les 10 rangs')}</b>
    <div class="small">${F('On monte en pointant des défauts justes, confirmés par les autres, et un peu avec le quiz.')}</div>
    <div class="mesa-rgs">${RANGS_NOMS.map((n, i) => `<div class="mesa-rgc${i === cur ? ' on' : ''}${i === 9 ? ' dk' : ''}">${badgeRang(i, 96)}<b>${F(n)}</b><span class="small">${F('{0} points', RANGS_PTS[i])}</span></div>`).join('')}</div>
    <div class="btns"><button class="btn" value="cancel">${tr('Fermer')}</button></div></form>`;
  d.addEventListener('close', () => d.remove()); d.showModal();
}
let MESP = null, mespT = 0;
function mespCharger() {
  if (!me || (MESP && Date.now() - mespT < 60e3)) return; mespT = Date.now();
  jetonCompte().then(j => j ? fetch(SHARE_API + '/api/points/moi', { headers: { authorization: 'Bearer ' + j }, cache: 'no-store' }) : null)
    .then(r => r && r.ok ? r.json() : null).then(o => { if (o) { MESP = o; if (location.hash.startsWith('#/analyses')) render(); } }).catch(() => {});
}
function mesOeil() {
  if (!me) return ''; mespCharger(); const P = MESP; if (!P) return '';
  const lo = RANGS_PTS[P.rang], pc = P.prochain ? Math.round((P.total - lo) / (P.prochain - lo) * 100) : 100;
  return `<div class="panel mesa-oeil"><button type="button" class="mesa-bdgb" data-act="mesrangs" aria-label="${esc(F('Les 10 rangs'))}">${badgeRang(P.rang, 70)}</button><div style="flex:1;min-width:0"><div class="small">${F('Mon œil de grader')}</div><b>${F(RANGS_NOMS[P.rang])}</b>
    <div class="small">${F('{0} points', P.total)}${P.mois ? ' · ' + F('{0} ce mois', P.mois) : ''}${P.place ? ' (' + F('{0}e', P.place) + ')' : ''}</div>
    ${P.prochain ? `<div class="mesa-bar" title="${esc(F(RANGS_NOMS[P.rang + 1]))}"><i style="width:${Math.max(3, Math.min(100, pc))}%"></i></div><div class="small">${F('{0} points pour {1}', P.prochain - P.total, F(RANGS_NOMS[P.rang + 1]))}</div>` : ''}
    <div class="mesa-bt"><button type="button" class="btn small" data-act="mesclass">${F('Classement')}</button><button type="button" class="btn small" data-act="mesrangs">${F('Les 10 rangs')}</button></div></div></div>`;
}
function mesClassement() {
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  const draw = c => { d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Classement du mois')}</b>
    ${!c ? `<div class="small">${F('Chargement…')}</div>` : c.top.length ? `<div class="mesa-l">${c.top.map((x, i) => `<div class="mesa-it">${badgeRang(x.r, 44)}<div class="mesa-tx"><b data-noi18n>${i + 1}. ${esc(x.p)}</b><div class="small">${F(RANGS_NOMS[x.r])}</div></div><span class="small">${F('{0} points', x.n)}</span></div>`).join('')}</div>` : `<div class="small">${F('Personne encore ce mois-ci. Pointe un défaut sur le lien d’une analyse pour entrer dans le classement.')}</div>`}
    <div class="small">${F('Un point par défaut que tu pointes et que d’autres confirment, sur le lien d’une analyse partagée. Remis à zéro chaque 1er du mois. Seuls les membres avec un pseudo (Salles) apparaissent.')}</div>
    <div class="btns"><button class="btn" value="cancel">${tr('Fermer')}</button></div></form>`; };
  draw(null); d.addEventListener('close', () => d.remove()); d.showModal();
  jetonCompte().then(j => fetch(SHARE_API + '/api/classement', { headers: j ? { authorization: 'Bearer ' + j } : {} })).then(r => r.json()).then(draw).catch(() => draw({ top: [] }));
}
// Avis pas encore vus sur ses analyses (pastille du menu « Mes analyses », voyage.js)
const avisNouveaux = () => { if (!me || !MESA) return 0; const v = avisVus(); return MESA.analyses.reduce((n, x) => n + Math.max(0, (x.avis || 0) - (v[x.code] || 0)), 0); };
window.CallItAvisNouveaux = avisNouveaux;
/* Alerte de nouveaux avis (étape 2b, 29/11/2026) : à l'ouverture de l'appli avec un compte, une petite phrase une fois par
   jour au plus, et la pastille du menu. Les notifications sur le téléphone et les e-mails viendront quand l'envoi sera prêt
   (Firebase pour le téléphone, PUSH_PRET dans mobile/natif/natif.js). */
function avisAlerte() {
  if (!me) return;
  mesaCharger().then(() => {
    const n = avisNouveaux(), j = new Date().toDateString();
    if (!n || load('avisAlerteJour', '') === j || location.hash.startsWith('#/analyses')) return;
    save('avisAlerteJour', j); toast(n > 1 ? F('{0} nouveaux avis sur tes analyses · Menu ☰, Mes analyses', n) : F('Un nouvel avis sur tes analyses · Menu ☰, Mes analyses'));
  });
}
function viewMesAnalyses() {
  const loc = load('liensAvis', []).filter(lienVivant);
  if (me) mesaCharger();
  const L = me ? (MESA ? MESA.analyses : null) : loc.map(x => ({ code: x.code, url: x.url, nom: x.nom, cree: x.exp - 7 * 864e5, exp: x.exp, pub: x.pub !== false, avis: null }));
  const vus = avisVus(), origs = new Set([...ctrOrigListe().values()].filter(l => l.orig !== false).map(l => l.code));
  const date = t => new Date(t).toLocaleDateString(UI, { day: 'numeric', month: 'short' });
  const row = x => { const nv = x.avis != null ? Math.max(0, x.avis - (vus[x.code] || 0)) : 0;
    return `<div class="mesa-it"><a class="mesa-img" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="${F('Ouvrir')}" style="background-image:url('${SHARE_API}/a/${x.code}-recto.jpg'),url('${SHARE_API}/a/${x.code}.jpg')"></a>
    <div class="mesa-tx"><b>${esc(x.nom || F('Analyse'))}</b><div class="small">${[date(x.cree), x.psa != null ? F('{0} au mieux', x.psa) : '', !me && x.exp ? F('jusqu’au {0}', date(x.exp)) : ''].filter(Boolean).join(' · ')}</div>
    ${origs.has(x.code) ? `<button type="button" class="linkbtn small mesa-orig" data-act="mesorig" data-c="${x.code}">${F('Retirer la photo originale')}</button>` : ''}
    ${x.pub ? `<button type="button" class="mesa-av" data-act="mesav" data-c="${x.code}">${x.avis == null ? F('Avis des visiteurs') : x.avis ? (x.avis > 1 ? F('{0} avis', x.avis) : F('1 avis')) : F('Pas encore d’avis')}${nv ? ` <span class="ctr-avn on">${F('{0} nouveaux', nv)}</span>` : ''}</button>` : ''}</div>
    <div class="mesa-bt"><a class="btn small" href="${esc(x.url)}" target="_blank" rel="noopener">${F('Ouvrir')}</a>${me ? `<button type="button" class="linkbtn small" data-act="mesdel" data-c="${x.code}">${F('Effacer')}</button>` : ''}</div></div>`; };
  const head = `<div class="top">${backBtn()}<h1 class="title">${F('Mes analyses')}</h1></div>`;
  const info = me ? `${mesOeil()}<div class="small">${MESA ? F('{0} sur {1} gardées dans ton compte. Les plus anciennes laissent la place aux nouvelles.', MESA.analyses.length, MESA.max) : ''}</div>`
    : `<div class="panel stack" style="gap:10px"><span class="small">${F('Sans compte, tes analyses partagées s’effacent après 7 jours. Avec un compte, tes 50 dernières sont gardées.')}</span><span class="row" style="gap:14px;align-items:center;flex-wrap:wrap"><a class="btn primary small" style="flex:none" href="#/reglages" data-act="mesacompte" data-cm="creer">${F('Créer mon compte')}</a><a class="linkbtn small" style="flex:none" href="#/reglages" data-act="mesacompte" data-cm="connecter">${F('Me connecter')}</a></span></div>`;
  const vide = videRiche({ cls: 'vr-dans', titre: F('Aucune analyse partagée'), texte: F('Partage une analyse depuis « Analyser la carte » : elle apparaît ici, avec les avis des visiteurs.'), actions: [['#/analyse', F('Analyser la carte'), true]] });
  const corps = !L ? `<div class="small">${mesaErr ? F('Lecture impossible. Vérifie ta connexion.') : F('Chargement…')}</div>` : L.length ? `<div class="mesa-l">${L.map(row).join('')}</div>` : vide;
  return head + `<div class="pad stack" style="gap:12px;margin-top:8px;max-width:640px">${info}${corps}</div>${tabs('')}`;
}
/* Devenir testeur de l'appli téléphone : une adresse e-mail, enregistrée dans la table « testeurs » (écriture seule).
   On ajoute ensuite l'adresse à la liste de test Google Play (ou TestFlight pour l'iPhone, plus tard).
   Pas de lien Google Play sur l'écran : il ne marche qu'une fois l'adresse ajoutée à la liste du test, sinon Play affiche une erreur
   et le testeur croit que son inscription a raté (29/11). Le lien part par e-mail, avec l'ajout.
   L'inscription est gardée sur l'appareil : en revenant sur la page, on voit « Tu es inscrit » et non un formulaire vide. */
// Pays (29/11, Jérémie veut savoir d'où viennent les testeurs) : depuis le 01/12, plus de question, on envoie le pays déjà
// choisi dans l'appli (Réglages), un champ de moins à remplir.
// iPhone (01/12/2026) : dès que le test TestFlight a un lien public, le mettre ici. L'écran iPhone montre alors un bouton
// « Rejoindre le test iPhone » qui marche tout de suite (TestFlight n'a pas besoin qu'on ajoute l'adresse à la main).
// Tant qu'il est vide : « Me prévenir » avec l'adresse, comme avant.
const TESTFLIGHT_LIEN = '';
const TESTEUR_LIEN = 'https://callitcards.com/testeur';
let testerOs = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android', testerBusy = false;
// Fonctions (et non const) : l'accueil peut s'afficher avant que cette partie du fichier soit lue
function testerDoneFor(os) { return (load('testeurInscrit', {}) || {})[os] || ''; }
// Lien « Devenir testeur » sur l'accueil et la bienvenue : pas dans l'appli téléphone (déjà installée), ni une fois inscrit
function testerPromo() { return !window.CallItNatif && !testerDoneFor('android') && !testerDoneFor('ios'); }
function phoneIc() { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>'; }
function viewTester() {
  const ios = testerOs === 'ios', mail = (typeof me !== 'undefined' && me && me.email) || '';
  const doneMail = testerDoneFor(testerOs), done = !!doneMail, tf = ios && TESTFLIGHT_LIEN;
  // Les 3 étapes, pour savoir tout de suite ce qui va se passer (01/12 : « plus simple »)
  // iPhone sans TestFlight (01/12, Jérémie) : on dit clairement qu'on s'inscrit sur une liste d'attente (lignes « ios » de la table testeurs)
  const steps = ios ? (tf ? ['Installe TestFlight, l’appli gratuite d’Apple.', 'Touche « Rejoindre le test iPhone ».', 'Installe CallIt! depuis TestFlight.']
    : ['Tu t’inscris sur la liste d’attente iPhone.', 'Dès que le test est ouvert, tu reçois un e-mail.', 'Tu installes CallIt! avec TestFlight, l’appli gratuite d’Apple.'])
    : ['Tu laisses ton adresse Gmail.', 'Sous 48 h, tu reçois un e-mail avec le lien.', 'Tu installes CallIt! depuis le Play Store.'];
  const invite = `<button type="button" class="btn" data-act="testinvite">${phoneIc()}Inviter un ami</button>`;
  return `<div class="top">${backBtn()}<h1 class="title">Devenir testeur</h1></div>
  <div class="pad stack" style="gap:14px;margin-top:8px;max-width:560px">
  <p style="font-size:var(--t-m);line-height:1.45;margin:0">Essaie l’appli <span class="marque"><span class="call">Call</span><span class="it">It!</span></span> sur ton téléphone avant sa sortie. Tu l’installes gratuitement et tu nous dis ce qui va et ce qui ne va pas.</p>
  <div class="face" role="group" aria-label="Ton téléphone" style="align-self:flex-start">${[['android', 'Android'], ['ios', 'iPhone']].map(([k, l]) => `<button type="button" data-act="testos" data-v="${k}" aria-pressed="${testerOs === k}">${l}</button>`).join('')}</div>
  ${steps && !done ? `<ol class="tst-steps">${steps.map(t => `<li>${t}</li>`).join('')}</ol>` : ''}
  ${tf ? `<div class="panel tst-row"><a class="btn primary" href="${esc(TESTFLIGHT_LIEN)}" target="_blank" rel="noopener">Rejoindre le test iPhone</a><span class="small">Ça marche tout de suite, sans inscription.</span></div>`
  : done ? `<div class="panel stack" style="gap:10px"><b style="font-size:var(--t-l)">C’est noté, merci !</b>
    ${ios ? `<p style="font-size:var(--t-m);margin:0">Tu es sur la liste d’attente de l’appli iPhone avec l’adresse <b data-noi18n>${esc(doneMail)}</b>. <span>Tu n’as rien d’autre à faire pour l’instant.</span></p>
    <p style="font-size:var(--t-m);margin:0">On t’écrit dès que le test iPhone est ouvert.</p>`
    : `<p style="font-size:var(--t-m);margin:0">Ton inscription est bien enregistrée avec l’adresse <b data-noi18n>${esc(doneMail)}</b>. <span>Tu n’as rien d’autre à faire pour l’instant.</span></p>`}
    ${ios ? ''
    : `<p style="font-size:var(--t-m);margin:0">Dès que ton accès au test est ouvert, on t’envoie un e-mail avec le lien pour installer CallIt! depuis le Play Store.</p>`}
    <div class="tst-row">${invite}<button type="button" class="linkbtn" data-act="testautre">Inscrire une autre adresse</button></div></div>`
  : `<form class="panel stack" data-act="testeur" style="gap:10px">
    <label class="stack" style="gap:6px"><span class="tst-lbl"><b style="font-size:var(--t-m)">${ios ? 'Ton adresse e-mail' : 'Ton adresse Gmail'}</b>${ios ? '' : '<span class="small">celle du Play Store</span>'}</span>
    <input class="fld" type="email" name="email" required maxlength="254" autocomplete="email" value="${esc(mail)}" placeholder="${ios ? 'nom@exemple.com' : 'nom@gmail.com'}"></label>
    <div class="tst-row"><button class="btn primary"${testerBusy ? ' disabled' : ''}>${ios ? 'M’inscrire sur la liste' : 'M’inscrire'}</button><span class="small">${ios ? 'L’appli iPhone arrive bientôt.' : 'Gratuit, sans engagement.'}</span></div></form>`}
  ${ios ? '' : `<div class="note"><b>Bonus testeur :</b> 4 000 crédits de scan offerts chaque mois pendant les tests, comme CallIt! Pro (environ 400 analyses complètes). Connecte-toi à CallIt! avec la même adresse.</div>`}
  ${done ? '' : `<div class="tst-row">${invite}<span class="small">Plus on est de testeurs, plus vite l’appli sort.</span></div>`}
  <p class="small" style="margin:0">Ton adresse sert seulement au test de l’appli. Elle n’est ni vendue ni utilisée pour de la publicité. <a href="#/confidentialite">Données personnelles</a></p>
  </div>${tabs('')}`;
}
async function testerInvite() {
  const text = tr('Essaie l’appli CallIt! avant sa sortie, c’est gratuit :');
  try { if (navigator.share) { await navigator.share({ title: 'CallIt!', text, url: TESTEUR_LIEN }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(TESTEUR_LIEN); toast(tr('Lien copié')); } catch (er) { toast(TESTEUR_LIEN); }
}
async function sendTester(f) {
  const email = (f.email.value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) { toast(tr('Adresse e-mail invalide')); return; }
  testerBusy = true; render();
  try { await inscrireTesteur(email, testerOs, true); } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  testerBusy = false; render();
}
// Enregistre une demande testeur (table « testeurs », écriture seule). Aussi appelée depuis la création de compte (case à cocher) :
// là, une erreur ne bloque pas le compte, elle est seulement dite.
async function inscrireTesteur(email, os, lever) {
  const pays = /^[A-Z]{2}$/.test(S.country || '') ? S.country : null;
  try {
    const c = await supa(); if (!c) throw new Error('hors ligne');
    const { error } = await c.from('testeurs').insert({ email, plateforme: os, langue: UI, pays });
    if (error && error.code !== '23505') throw error; // 23505 : déjà inscrit, c'est bon aussi
    const m = load('testeurInscrit', {}) || {}; m[os] = email; save('testeurInscrit', m);
    if (!lever) render(); // depuis le compte : la case disparaît, la confirmation le dit
    if (!error) fetch(SHARE_API + '/api/alerte', { method: 'POST', keepalive: true }).catch(() => {}); // prévient Jérémie sur son téléphone
  } catch (er) { if (lever) throw er; toast(tr('Inscription au test impossible pour le moment. Réessaie depuis « Devenir testeur ».')); }
}
function testerOsAppareil() { return /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android'; }
function prompt0(label, value, onOk) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><label class="field">${esc(label)}<input name="v" maxlength="40" value="${esc(value)}" required></label><div class="btns"><button class="btn" value="cancel" formnovalidate>Annuler</button><button class="btn primary" value="ok">OK</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  d.addEventListener('close', () => { const v = f.v.value.trim(); if (d.returnValue === 'ok' && v) onOk(v); d.remove(); });
  d.showModal(); f.v.focus();
}
function ask(question, okLabel, onOk) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(question)}</b><div class="btns"><button class="btn" value="cancel">Annuler</button><button class="btn primary ink" value="ok">${esc(okLabel)}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.remove(); if (ok) onOk(); });
  d.showModal();
}
let toastT;
/* 21/12/2026 (Jérémie : « une petite animation pour dire que le lien est copié ») : le bouton lui-même devient vert, une coche
   s'y dessine avec « Copié », puis il reprend son texte 2 s après. Sa largeur est gardée pour que rien ne bouge autour. */
function copieFaite(b) {
  if (!b || b.dataset.copie) return; const avant = b.innerHTML; b.dataset.copie = '1'; b.style.width = b.offsetWidth + 'px'; b.style.height = b.offsetHeight + 'px'; // même taille pendant « Copié » (22/12/2026 : il grandissait)
  b.innerHTML = `<svg class="copie-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>${esc(tr('Copié'))}</span>`;
  b.classList.add('copie-faite'); b.setAttribute('aria-live', 'polite');
  setTimeout(() => { if (!b.isConnected) return; b.classList.remove('copie-faite'); b.innerHTML = avant; delete b.dataset.copie; b.style.width = b.style.height = ''; }, 2000);
}
function toast(msg) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.classList.remove('sortie'); t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => toastSortie(t), 2200); }
// Le petit message s'efface en fondu au lieu de disparaître d'un coup (12/12/2026)
function toastSortie(t) { if (calmMotion() || !t.isConnected) return t.remove(); t.classList.add('sortie'); toastT = setTimeout(() => t.remove(), 160); }

// Exemples de recherche des autres jeux : les noms des cartes les plus cotées du jeu ouvert (les exemples Pokémon
// donnaient « Aucune carte » dans Magic, One Piece…). Un seul passage sur la base, gardé tant qu'on ne change pas de jeu.
let ideesMemo = { jeu: '', n: 0, l: [] };
function ideesJeu() {
  if (ideesMemo.jeu === GAME && ideesMemo.n === CARDS.length) return ideesMemo.l;
  const meilleur = new Map();
  for (const c of CARDS) { const v = price(c); if (!(v > 0)) continue; const n = cardName(c); if (!n || n.length > 28) continue; if (!(meilleur.get(n) >= v)) meilleur.set(n, v); }
  const l = [...meilleur].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  ideesMemo = { jeu: GAME, n: CARDS.length, l };
  return l;
}
// Carte écrite en exemple dans un champ (« ex. Dracaufeu 4/102 ») : dans un autre jeu, une carte connue de ce jeu (24/12/2026)
const CARTE_EX = { op: 'op:OP-05:OP05-119', mtg: 'mtg:lea:161', ygo: 'ygo:LOB-374:LOB-005', lor: 'lor:1:42', fab: 'fab:WTR-U:WTR150', rb: 'rb:OGN:202', gun: 'gun:GD01:GD01-001', dg: 'dg:BT1:BT1-010' };
function carteExemple(pkm, sansNum) {
  if (PKM) return pkm || (UI === 'fr' ? 'Dracaufeu' : UI === 'de' ? 'Glurak' : 'Charizard') + ' 4/102';
  const c = BYKEY.get(CARTE_EX[GAME]);
  return !c ? 'Mbappé Topps Chrome 2023' : sansNum ? cardName(c) : cardName(c) + ' ' + numLabel(c); // sans carte : le jeu « Sport »
}
/* ---------- Actions ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'FORM') return;
  const a = el.dataset.act;
  if (a === 'reload') { location.reload(); return; }
  if (a === 'gamechip') { switchGame(el.dataset.v); return; }
  if (a === 'wjeu') { toggleWelcomeGame(el.dataset.v); return; }
  if (a === 'inext' || a === 'iback') { introGo(a === 'inext' ? 1 : -1); return; }
  if (a === 'wconnect') { document.documentElement.classList.remove('premiere'); presetLangs(); S.face = 'galerie'; S.langsSet = true; introStep = 0; saveS(); applyTheme(); acctMode = 'connecter'; acctVoir = true; acctInconnu = ''; location.hash = '#/reglages'; render(); }
  // « C'est parti » ou « Passer » : arrivé par un lien vers une page précise (compte, recherche, annonce…), on y reste ; sinon l'accueil
  else if (a === 'wdone') { document.documentElement.classList.remove('premiere'); presetLangs(); S.face = 'galerie'; S.langsSet = true; introStep = 0; saveS(); applyTheme(); if (!/^#\/./.test(location.hash)) location.hash = '#/';
    const j1 = wPremier || (Array.isArray(S.jeux) && S.jeux.length && !S.jeux.includes(GAME) ? S.jeux[0] : ''), autre = j1 && j1 !== GAME && !!GAMES[j1]; wPremier = ''; // jeu affiché décoché sur « Tes jeux »
    // Ses cartes sont déjà là : l'accueil est dessiné une seule fois, avec ce jeu (24/12/2026 : celui de Pokémon l'était d'abord, pour rien)
    if (!autre || !GAME_MEM.has(j1)) { render(); window.scrollTo(0, 0); }
    if (autre) switchGame(j1); }
  else if (a === 'pushon') { window.CallItNatif.notifications.activer().then(r => { toast(tr(r.ok ? 'Alertes activées' : 'Les notifications sont refusées dans les réglages du téléphone.')); render(); }); }
  else if (a === 'facemenu') openFaceSheet();
  else if (a === 'vue') { S.vue = el.dataset.v === 'liste' ? 'liste' : 'grille'; saveS(); render(); }
  else if (a === 'face') { S.face = el.dataset.v; saveS(); applyTheme(); render(); }
  else if (a === 'theme') { S.theme = el.dataset.v; saveS(); applyTheme(); render(); }
  else if (a === 'acctouvrir') { acctOuvert = true; render(); setTimeout(() => { const f = document.querySelector('#compte input[type=email]'); if (f) f.focus(); }, 60); }
  else if (a === 'tuiles') { S.tuiles = el.dataset.v === '1'; saveS(); render(); }
  else if (a === 'back') { if (navDepth > 0) { goingBack = true; history.back(); } else { versArriere = true; location.hash = el.dataset.to || '#/'; } }
  else if (a === 'more') { shown += 60; render(); }
  else if (a === 'showhidden') { showHidden = !showHidden; render(); }
  else if (a === 'cond') openCondSheet();
  else if (a === 'add') openItemSheet(el.dataset.key);
  else if (a === 'ficheajout') ficheAjout(el.dataset.key);
  else if (a === 'ctradd') { // depuis l'analyse : la langue de l'exemplaire et l'état lu par l'IA (le plus abîmé des deux faces)
    const order = CONDS.map(x => x[0]), e = ctrEtat(ctrIaFaces().map(x => x.j)), cond = e && order.includes(e.k2) ? e.k2 : undefined;
    openItemSheet(CTR.key, null, { lang: CTR.lang, cond });
  }
  else if (a === 'edit') { const it = collection.find(x => x.id === el.dataset.id); if (it) openItemSheet(it.key, it.id); }
  else if (a === 'group') { groupBy = el.dataset.v; render(); }
  else if (a === 'follow') toggleFollow(el.dataset.v);
  else if (a === 'feedback') openFeedback();
  else if (a === 'testos') { testerOs = el.dataset.v; render(); }
  else if (a === 'testinvite') testerInvite();
  else if (a === 'testautre') { const m = load('testeurInscrit', {}) || {}; delete m[testerOs]; save('testeurInscrit', m); render(); }
  else if (a === 'ctrshare') ctrShare();
  else if (a === 'ctrsocial') { if (window.CallItSalles) CallItSalles.depuisAnalyse(); }
  else if (a === 'ctrzv') ctrZoomView(+el.dataset.i);
  else if (a === 'ctrdefauts') { if (window.CallItDefauts) CallItDefauts.ouvrir(); }
  else if (a === 'ctrcarte' && window.CallItDefauts && CallItDefauts.ouvrir()) { /* grande image avec les défauts numérotés */ }
  else if (a === 'ctrcarte') { const d = document.createElement('dialog'); d.className = 'ph-view ctr-zv'; d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${F('Fermer')}"><img class="ctr-carte-big" src="${esc(ctrSrc(CTR.img))}" alt=""></button></form>`; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', () => d.close()); d.showModal(); }
  else if (a === 'ctravis') ctrAvis();
  else if (a === 'ctrauth') ctrAuth();
  else if (a === 'ctravisv') ctrAvisVisiteurs();
  else if (a === 'mesacompte') save('retourConnexion', '#/analyses');
  else if (a === 'mesclass') mesClassement();
  else if (a === 'mesrangs') mesRangs(MESP ? MESP.rang : -1);
  else if (a === 'mesav') {
    const c = el.dataset.c, x = ((MESA && MESA.analyses) || []).find(y => y.code === c), o = load('liensAvis', []).find(y => y.code === c);
    ctrAvisVisiteurs({ ...(x || {}), ...(o || {}), code: c, url: (o || x || {}).url || 'https://callitcards.com/' + c, garde: !!x || !!(o && o.garde), carte: (x && x.carte) || (o && o.carte) || '' });
  }
  else if (a === 'mesorig') { el.disabled = true; ctrOrigRetirer(el.dataset.c).then(ok => { toast(F(ok ? 'Photo originale retirée' : 'Envoi impossible, réessaie.')); render(); }); }
  else if (a === 'mesdel') {
    const c = el.dataset.c;
    ask(F('Effacer cette analyse ? Le lien, les photos et les avis des visiteurs disparaissent pour tout le monde.'), F('Effacer'), async () => {
      const j = await jetonCompte(); const r = j ? await fetch(SHARE_API + '/api/compte/analyses/' + c, { method: 'DELETE', headers: { authorization: 'Bearer ' + j } }).catch(() => null) : null;
      if (!r || !r.ok) { toast(F('Envoi impossible, réessaie.')); return; }
      save('liensAvis', load('liensAvis', []).filter(y => y.code !== c)); if (MESA) MESA.analyses = MESA.analyses.filter(y => y.code !== c);
      if (CTR.link && CTR.link.code === c) CTR.link = null; (CTR.liens || new Map()).forEach((l, k) => { if (l.code === c) CTR.liens.delete(k); });
      if (ctrOrigListe().delete(c)) ctrOrigNoter(); toast(F('Analyse effacée')); render();
    });
  }
  else if (a === 'artsort') { artSort = el.dataset.v; render(); }
  else if (a === 'artmissing') { artMissing = !artMissing; artShown = 48; render(); }
  else if (a === 'artmore') { artShown += 48; render(); }
  else if (a === 'asort') { artistSort = el.dataset.v; artistShown = 30; render(); }
  else if (a === 'scania') scanIa();
  else if (a === 'scanagain') { if (window.CallItScanChoice) CallItScanChoice(); else { const i = document.getElementById('scanfile'); if (i) i.click(); } }
  else if (a === 'scanana') { const f = scanFile, c = scanState && scanState.sure && scanState.results[0]; if (f && window.CallItScanner) CallItScanner.depuisScan(f, c ? c.key : ''); else if (f) { ctrRepart(); location.hash = '#/analyse' + (c ? '?carte=' + encodeURIComponent(c.key) : ''); setTimeout(() => ctrLoad(f), 60); } }
  else if (a === 'scanctr') { const f = scanFile, c = scanState && scanState.sure && scanState.results[0]; if (f) { ctrRepart(); location.hash = '#/centrage' + (c ? '?carte=' + encodeURIComponent(c.key) : ''); setTimeout(() => ctrLoad(f), 60); } }
  else if (a === 'scanclose') { scanState = null; const { q } = parseHash(); if (q.get('scan')) { q.delete('scan'); location.hash = '#/recherche' + (q.toString() ? '?' + q : ''); } else render(); }
  else if (a === 'heart') { e.preventDefault(); e.stopPropagation(); const k = el.dataset.key; toggleWish(k); coeurPop(k); }
  else if (a === 'offres') { e.preventDefault(); allerAuxOffres(); }
  else if (a === 'cmgo') { e.preventDefault(); e.stopPropagation(); openCmSheet(el.dataset.key, el.dataset.lang); }
  else if (a === 'deckwish') { e.preventDefault(); deckWish(el.dataset.id); }
  else if (a === 'ctrside') { if (el.dataset.v !== CTR.side) { CTR.faces[CTR.side] = { img: CTR.img, L: CTR.L, sel: CTR.sel, ia: CTR.ia }; CTR.side = el.dataset.v; const f = CTR.faces[CTR.side] || {}; CTR.img = f.img || null; CTR.L = f.L || null; CTR.sel = f.sel || 0; CTR.ia = f.ia || null; CTR.zoom = 1; CTR.sx = CTR.sy = 0; if (typeof RD !== 'undefined') RD.open = false; } render(); if (!el.closest('.ctr-pli')) window.scrollTo(0, 0); }
  else if (a === 'ctria') ctrIaRun();
  else if (a === 'ctrscanana') { if (window.CallItScanner && CallItScanner.lancer) CallItScanner.lancer(); }
  else if (a === 'ctrcompte') {
    const connexion = () => { save('retourConnexion', CTR.mode === 'analyser' ? '#/analyse' : '#/centrage'); if (!el.dataset.cm) acctMode = 'creer'; acctVoir = true; acctInconnu = ''; toast(F('Connecte-toi pour l’analyse complète : le compte est gratuit.')); location.hash = '#/reglages'; };
    if (membre() && window.CallItCredits) { el.disabled = true; CallItCredits.debloque(() => { if (window.CallItScanner) CallItScanner.lancer(); }).then(ok => { el.disabled = false; if (!ok) connexion(); }); }
    else connexion();
  }
  else if (a === 'ctrask') ctrAskSend(el.dataset.q);
  else if (a === 'scanenvoi') openEnvoiScan();
  else if (a === 'ctrqui') { const av = CTR.type; CTR.key = el.dataset.key; CTR.ref = null; CTR.recCle = true; CTR.typeVoir = false; if (CTR.rec) CTR.rec.non = false; ctrAdapteType(av); render(); }
  else if (a === 'ctrquinon') { if (CTR.rec) CTR.rec.non = true; if (CTR.recCle) { const av = CTR.type; CTR.key = ''; CTR.ref = null; CTR.recCle = false; ctrAdapteType(av); } render(); }
  else if (a === 'ctrtypevoir') { CTR.typeVoir = true; render(); }
  else if (a === 'ctrquisans') { if (CTR.rec) CTR.rec.sans = true; render(); }
  else if (a === 'agpick') { CTR.pick = true; render(); const i = document.getElementById('agq'); if (i) i.focus(); }
  else if (a === 'agcard') { const av = CTR.type; CTR.key = el.dataset.key; CTR.ref = null; CTR.pick = false; ctrAdapteType(av); render(); window.scrollTo(0, 0); }
  else if (a === 'ctrok') { if (CTR.img) { if (window.CallItDepart) CallItDepart.marque('mesure'); CTR.okd.add(CTR.img); (CTR.vu = CTR.vu || new Set()).add(CTR.img); } /* vu : traits vérifiés par la personne, pas à refaire (01/12/2026) */ ctrGarde(); if (CTR.mode !== 'analyser' && window.CallItScanner && CallItScanner.suiteVient && CallItScanner.suiteVient()) { CallItScanner.suiteAnalyse(); return; } /* 23/12/2026 : l'analyse part d'ici, la carte s'envole de cet écran sans que « Ton centrage » passe entre les deux */ render(); window.scrollTo(0, 0); if (CTR.mode === 'analyser') ctrSuite(); else if (CTR.scan && CTR.side === 'recto' && CTR.faces.verso && CTR.faces.verso.img && !CTR.okd.has(CTR.faces.verso.img)) ctrFace('verso'); else if (CTR.scan && window.CallItScanner && CallItScanner.suiteAnalyse) { /* verso ajouté après l'analyse du recto et validé en premier (20/12/2026) : on finit sur « Ton centrage », comme dans l'autre ordre, pas sur l'ancien résultat du recto seul */ const vi = CTR.side === 'recto' && CTR.faces.verso && CTR.faces.verso.img; if (vi && CTR.okd.has(vi) && (CTR.iaAll || {})[CTR.img] && !(CTR.iaAll || {})[vi]) ctrFace('verso'); CallItScanner.suiteAnalyse(); } }
  else if (a === 'ctrgo') { ctrFace('recto'); ctrIaRun(); }
  else if (a === 'ctredit') { CTR.okd.delete(CTR.img); render(); }
  else if (a === 'ctrcourbeign') { if (CTR.img) CTR.courbeIgn.add(CTR.img); render(); }
  else if (a === 'ctrcourbecompte') { CTR.courbeIgn.delete(CTR.img); render(); }
  else if (a === 'ctrcourbenon') { if (CTR.img) CTR.courbeNon.add(CTR.img); render(); }
  else if (a === 'ctrzoom') { ctrZoomTo((CTR.zoom || 1) * (+el.dataset.v > 0 ? 1.5 : 1 / 1.5)); }
  else if (a === 'install') { if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } else toast(F('Sur iPhone : touche « Partager » puis « Sur l’écran d’accueil »')); }
  else if (a === 'ctrsel') { CTR.sel = +el.dataset.v; ctrSoft(); }
  else if (a === 'ctrside2') { const cadre = CTR.sel % 4 === 1 || CTR.sel % 4 === 2; CTR.sel = CTR_SIDE[el.dataset.v][cadre ? 1 : 0]; ctrSoft(); }
  else if (a === 'ctrref') {
    const c = BYKEY.get(CTR.key); if (!c) return;
    if (el.dataset.v === '0') { if (CTR.ref) CTR.ref.on = false; ctrSoft(); }
    else if (CTR.ref && CTR.ref.key === CTR.key && CTR.ref.sh) { CTR.ref.on = true; ctrSoft(); }
    else { const key = CTR.key; CTR.ref = { key, wait: true }; ctrSoft(); ctrRefMeasure(c).then(sh => { if (CTR.key !== key) return; CTR.ref = sh ? { key, sh, on: true } : { key, err: true }; ctrSoft(); }); }
  }
  else if (a === 'agsort') { S.agSort = el.dataset.v; saveS(); const y = window.scrollY; render(); window.scrollTo(0, y); }
  else if (a === 'ctrtype') { CTR.type = el.dataset.v; const y = window.scrollY; CTR.okd.delete(CTR.img);
    // photo déjà mesurée : on replace seulement les traits verts selon le nouveau type
    if (CTR.img && CTR.L) { const img = new Image(); img.onload = () => { try { const o = CTR.L, L = ctrDetect(img, { x: o[0], y: o[4] }); CTR.L = o.map((v, i) => [1, 2, 5, 6].includes(i) ? L[i] : v); } catch (e) {} render(); window.scrollTo(0, y); }; img.src = CTR.img; }
    else { render(); window.scrollTo(0, y); } }
  else if (a === 'ctrkind') { CTR.sel = CTR_SIDE[ctrSideOf(CTR.sel)][+el.dataset.v]; ctrSoft(); }
  else if (a === 'ctrnudge') { if (ctrHoldClick) ctrHoldClick = false; else if (CTR.L) { ctrNudge(+el.dataset.v); ctrSoft(); } }
  else if (a === 'ctrex') { if (el.dataset.k === 'first') CTR.first = el.dataset.v === '1'; else CTR.lang = CTR.lang === el.dataset.v ? '' : el.dataset.v; render(); }
  else if (a === 'ctrnext') { if (CTR.L) { CTR.sel = ctrNext(CTR.sel); ctrSoft(); } }
  else if (a === 'deckcopy') { e.preventDefault(); copyMetaDeck(el.dataset.id); }
  else if (a === 'mydeckedit') { e.preventDefault(); deckEditId = el.dataset.id; render(); }
  else if (a === 'mydeckcopy') { e.preventDefault(); const d = myDecks.find(x => x.id === el.dataset.id); if (d) navigator.clipboard.writeText(deckText(d)).then(() => toast(F('Liste copiée')), () => toast(F('Copie impossible'))); }
  else if (a === 'mydeckdel') { e.preventDefault(); const d = myDecks.find(x => x.id === el.dataset.id); if (d) ask(F('Supprimer le deck « {0} » ?', d.name), F('Supprimer'), () => { myDecks = myDecks.filter(x => x !== d); markDeleted(d.id, 'deck'); saveDecks(); location.hash = '#/'; }); }
  else if (a === 'mydeckwish') { e.preventDefault(); myDeckWish(el.dataset.id); }
  else if (a === 'wishsheet') { e.preventDefault(); openWishSheet(el.dataset.key); }
  else if (a === 'wf') { wishFolder = el.dataset.v; render(); }
  else if (a === 'wfnew') { const n = prompt0('Nom du dossier', '', v => { const id = 'f' + Date.now().toString(36); wish.folders.push({ id, name: v }); wishFolder = id; saveWish(); render(); }); void n; }
  else if (a === 'wfren') { const f = wish.folders.find(x => x.id === el.dataset.v); if (f) prompt0('Nouveau nom', f.name, v => { f.name = v; saveWish(); render(); }); }
  else if (a === 'wfdel') { const f = wish.folders.find(x => x.id === el.dataset.v); if (f) ask(F('Supprimer le dossier « {0} » ? Ses envies vont dans « Mes envies ».', f.name), 'Supprimer', () => { wish.items.forEach(x => { if (x.folder === f.id) x.folder = 'f0'; }); wish.folders = wish.folders.filter(x => x !== f); markDeleted(f.id, 'folder'); wishFolder = ''; saveWish(); render(); }); }
  else if (a === 'expclose') { LIEN_EXPIRE = false; if (el.tagName !== 'A') render(); }
  else if (a === 'pushtype1') { pushSetType(el.dataset.k, true); save('pushSuggestAt', Date.now()); toast(tr('C’est remis.')); render(); }
  else if (a === 'pushsuggestno') { save('pushSuggestAt', Date.now()); render(); }
  else if (a === 'bannerclose') { save('bannerClosedAt', collection.length + sealedCol.length); render(); }
  else if (a === 'syncnow') syncNow(true);
  else if (a === 'logout') { if (sb) sb.auth.signOut().then(() => { me = null; toast('Déconnecté. Ta collection reste sur cet appareil.'); render(); }); }
  else if (a === 'statsreload') { e.preventDefault(); STATS = null; statsErr = ''; loadStats(); }
  else if (a === 'delacct') { e.preventDefault(); ask('Supprimer ton compte et ta collection en ligne ? La collection reste sur cet appareil. Tes analyses partagées sont effacées.', 'Supprimer', async () => {
    // Analyses partagées gardées dans le compte (cloudflare/comptes.js) : effacées d'abord, sinon on ne supprime pas le compte
    const jt = await jetonCompte(); if (jt) { const r = await fetch(SHARE_API + '/api/compte/effacer', { method: 'POST', headers: { authorization: 'Bearer ' + jt } }).catch(() => null); if (!r || !r.ok) { toast('Suppression impossible, réessaie'); return; } save('liensAvis', load('liensAvis', []).filter(x => !x.garde)); MESA = null; }
    // Photos envoyées par le compte (publications du Social, erreurs d'impression) : son dossier dans les deux stockages est vidé avant le compte
    const moi = me && me.id;
    if (moi) for (const b of ['social', 'erreurs']) for (let i = 0; i < 50; i++) {
      const l = await sb.storage.from(b).list(moi, { limit: 100 }).catch(() => null); if (!l || l.error) { toast('Suppression impossible, réessaie'); return; }
      const noms = (l.data || []).filter(f => f && f.id && f.name).map(f => moi + '/' + f.name); if (!noms.length) break;
      const r = await sb.storage.from(b).remove(noms).catch(() => null); if (!r || r.error) { toast('Suppression impossible, réessaie'); return; }
      if (!(r.data || []).length) break;
    }
    const { error } = await sb.rpc('supprimer_mon_compte'); if (error) { toast('Suppression impossible, réessaie'); return; } await sb.auth.signOut(); me = null; lastSync = null; save('lastSync', null); toast('Compte supprimé'); render(); }); }
  else if (a === 'slang') { sealedLang = el.dataset.v; render(); }
  else if (a === 'sadd') openSealedSheet(el.dataset.id, el.dataset.lang);
  else if (a === 'sdel') ask('Retirer ce produit de ta collection ?', 'Retirer', () => { sealedCol = sealedCol.filter(x => x.id !== el.dataset.id); markDeleted(el.dataset.id, 'sealed'); saveSealed(); render(); });
  else if (a === 'smore') { sealedShown += 40; render(); }
  else if (a === 'sopen') { const k = el.dataset.k; SEAL_OPEN.has(k) ? SEAL_OPEN.delete(k) : SEAL_OPEN.add(k); const y = el.getBoundingClientRect().top; render(); const n = document.querySelector(`[data-act="sopen"][data-k="${CSS.escape(k)}"]`); if (n) window.scrollBy(0, n.getBoundingClientRect().top - y); }
  else if (a === 'smore2') { SEAL_MORE.set(el.dataset.k, (SEAL_MORE.get(el.dataset.k) || 30) + 30); render(); }
  else if (a === 'setopen') { const k = el.dataset.k; SET_OPEN.has(k) ? SET_OPEN.delete(k) : SET_OPEN.add(k); const y = el.getBoundingClientRect().top; render(); const n = document.querySelector(`[data-act="setopen"][data-k="${CSS.escape(k)}"]`); if (n) window.scrollBy(0, n.getBoundingClientRect().top - y); }
  else if (a === 'setopenall') { const z = el.dataset.z; SET_OPEN = new Set([...SET_OPEN].filter(k => k[0] !== z)); SET_OPEN.add(z); if (el.dataset.v === '1') DB.sets.forEach(st => SET_OPEN.add(z + 'y:' + year(st))); render(); }
  else if (a === 'sopenall') { if (el.dataset.v === '1') { SEAL_OPEN = new Set(); for (const x of SEALED.items) { const st = sealSet(x); SEAL_OPEN.add('c:' + (st ? st.id : 't:' + x.catFr)); SEAL_OPEN.add('y:' + (st ? year(st) || '—' : F('Hors collection'))); } } else SEAL_OPEN = new Set(); render(); }
  else if (a === 'mall') { const y = window.scrollY; moversAll[el.dataset.v] = !moversAll[el.dataset.v]; render(); window.scrollTo(0, y); }
  else if (a === 'gosearch') { focusSearch = true; }
  else if (a === 'cmcond') { const y = window.scrollY; cmCond = el.dataset.v; render(); window.scrollTo(0, y); }
  else if (a === 'flang') { const y = window.scrollY; history.replaceState(history.state, '', location.pathname + location.search + '#/carte/' + encodeURIComponent(el.dataset.key) + '?lang=' + el.dataset.v); render(); window.scrollTo(0, y); }
  else if (a === 'vsort') { const y = window.scrollY; verSort = el.dataset.v; render(); window.scrollTo(0, y); }
  else if (a === 'idx') { if (el.dataset.v !== idxTab) IXFLIP = ixPodAvant(); idxTab = el.dataset.v; render(); }
  else if (a === 'ixinfo') ixInfo();
  else if (a === 'ftab') { const avant = ficheTab; ficheTab = el.dataset.v; app.querySelectorAll('.fc-tabs [role="tab"]').forEach(b => b.setAttribute('aria-selected', b === el)); ficheTabGlisse(avant, ficheTab); }
  else if (a === 'fshare' && window.CallItCherche && !el.dataset.direct) shareChoice(el.dataset.key); // Partager la fiche ou « Je cherche cette carte » (cherche.js)
  else if (a === 'fshare') { const c = BYKEY.get(el.dataset.key), url = 'https://callitcards.com/' + location.hash; if (navigator.share) navigator.share({ title: c ? cardName(c) : 'CallIt!', url }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast(tr('Lien copié')), () => toast(F('Copie impossible'))); }
  else if (a === 'graded1') { gradEd1 = el.dataset.v === '1'; gradeesBloc(EBAY_ANN.get(EBAY_DERNIERE)); }
  else if (a === 'ebaylang') { ebayLang = el.dataset.v || ''; save('ebayLang', ebayLang); loadEbay(); }
  else if (a === 'hp') { if (el.disabled) return; histPeriod = +el.dataset.v; drawHist(); }
  else if (a === 'amore') { artistShown += 30; render(); }
  else if (a === 'lang') { const v = el.dataset.v; if (!S.excluded.includes(v) && S.excluded.length >= LANGS.length - 1) { toast('Garde au moins une langue'); return; } S.excluded = S.excluded.includes(v) ? S.excluded.filter(x => x !== v) : [...S.excluded, v]; S.langsSet = true; saveS(); render(); }
  else if (a === 'unfilter') { const { q } = parseHash(); q.delete(el.dataset.k); location.hash = '#/recherche' + (q.toString() ? '?' + q : ''); }
  else if (a === 'export') exportCol();
  else if (a === 'wipe') ask('Effacer ta collection et tes réglages sur cet appareil ?', 'Tout effacer', () => { try { Object.keys(localStorage).filter(k => k.startsWith(STORE) || k === 'callit.anthropicKey' || k === 'callit.liveIA').forEach(k => localStorage.removeItem(k)); } catch (e) {} location.hash = '#/'; location.reload(); });
});
document.addEventListener('change', e => {
  if ((e.target.id === 'ctrfile' || e.target.id === 'ctrfile2' || e.target.id === 'ctrfile3') && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; ctrPhoto(f); return; }
  if ((e.target.id === 'scanfile' || e.target.id === 'scanfile2') && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; runScan(f); return; }
  const el = e.target; const a = el.dataset && el.dataset.act; if (!a) return;
  if (a === 'game') { switchGame(el.value); }
  else if (a === 'sort') { S.sort = el.value; saveS(); shown = 60; render(); }
  else if (a === 'uilang') { S.ui = el.value; S.nameLang = el.value; presetLangs(); saveS(); location.reload(); }
  else if (a === 'set') { const av = userCur(); S[el.dataset.k] = el.value; saveS(); if (userCur() !== av) changeMonnaie(av); render(); }
  else if (a === 'tuilessw') { S.tuiles = el.checked; saveS(); }
  else if (a === 'exclsearch') { S.exclSearch = el.checked; saveS(); }
  else if (a === 'pushtype') { pushSetType(el.dataset.k, el.checked); }
  else if (a === 'anylang') { el.checked ? anyLang.add(el.dataset.key) : anyLang.delete(el.dataset.key); save('anyLang', [...anyLang]); toast(el.checked ? 'Cette carte s\'affichera dans toutes les langues' : 'Exception retirée'); }
  else if (a === 'import') importCol(el.files[0]);
  else if (a === 'hclean') { histClean = el.checked; drawHist(); }
  else if (a === 'hventes') { histVentes = el.checked; drawHist(); }
  else if (a === 'ctrgraders') { S.soumettre = el.checked; saveS();
    // Sur le résultat du centrage, la mesure est finie : le jury s'ouvre tout de suite (publication, ou création du compte)
    if (el.checked && el.closest('.vc') && window.CallItSalles) CallItSalles.depuisAnalyse(); }
});
let searchT;
document.addEventListener('input', e => {
  if (e.target.id === 'deckq') { const v = e.target.value.trim().toLowerCase(); let n = 0; document.querySelectorAll('#metadecks > .line').forEach(el => { const ok = !v || el.dataset.hay.includes(v); el.style.display = ok ? '' : 'none'; n += ok; }); const none = document.getElementById('deckq-none'); if (none) none.style.display = n ? 'none' : ''; return; }
  if (e.target.id === 'agq') { agSearch(e.target.value); return; }
  if (e.target.id === 'aq') { clearTimeout(searchT); searchT = setTimeout(() => { artistQ = e.target.value; artistShown = 30; render(true); }, 150); return; }
  if (e.target.id === 'homeq') { const v = e.target.value; if (v.trim()) { focusSearch = true; location.hash = '#/recherche?q=' + encodeURIComponent(v); } return; }
  if (e.target.id !== 'q') return;
  clearTimeout(searchT);
  searchT = setTimeout(() => { const { q } = parseHash(); const raw = e.target.value; raw.trim() ? q.set('q', raw) : q.delete('q'); q.delete('cameo'); history.replaceState(null, '', '#/recherche' + (q.toString() ? '?' + q : '')); render(true); }, 180);
});
document.addEventListener('submit', e => {
  const fm = e.target.dataset.form;
  if (fm === 'ctrask') { e.preventDefault(); const i = e.target.querySelector('#ctrq'); ctrAskSend(i.value); return; }
  if (fm === 'newdeck' || fm === 'editdeck') {
    e.preventDefault(); const f = e.target, name = f.name.value.trim().slice(0, 60) || F('Mon deck'), list = parseDeckText(f.list.value);
    if (fm === 'newdeck') { const nd = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, list, created: new Date().toISOString().slice(0, 10), game: GAME }; myDecks.unshift(nd); saveDecks(); location.hash = '#/mondeck/' + nd.id; }
    else { const d = myDecks.find(x => x.id === f.dataset.id); if (d) { d.name = name; d.list = list; d.updated = new Date().toISOString().slice(0, 10); saveDecks(); } deckEditId = ''; render(); }
    const bad = list.filter(x => !x[4]).length; toast(bad ? F(bad > 1 ? '{0} lignes non reconnues : vérifie le nom' : '{0} ligne non reconnue : vérifie le nom', bad) : F('Deck enregistré')); return;
  }
  if (e.target.dataset.act === 'testeur') { e.preventDefault(); sendTester(e.target); return; }
  if (e.target.dataset.act === 'magic') { e.preventDefault(); const v = e.target.email.value.trim(), x = e.submitter ? e.submitter.value === 'connecter' : acctMode === 'connecter'; if (x !== (acctMode === 'connecter')) acctMode = x ? 'connecter' : 'creer'; if (v) { acctTesteur = ''; if (e.target.testeur && e.target.testeur.checked) { acctTesteur = testerOsAppareil(); inscrireTesteur(v.toLowerCase(), acctTesteur); } sendMagicLink(v, x); } return; }
  if (e.target.dataset.act !== 'search') return; e.preventDefault(); const i = e.target.querySelector('input'); i.blur();
});

function exportCol() {
  const blob = new Blob([JSON.stringify({ app: 'CallIt!', version: 1, exported: new Date().toISOString(), settings: S, collection, sealed: sealedCol, wish, decks: myDecks, anyLang: [...anyLang] }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'callit-collection-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importCol(file) {
  if (!file) return;
  file.text().then(t => {
    const j = JSON.parse(t); if (!j || !Array.isArray(j.collection)) throw new Error('format');
    j.collection = cleanList(j.collection, 'card'); j.sealed = cleanList(j.sealed, 'sealed'); j.decks = cleanList(j.decks, 'deck');
    const known = j.collection.filter(it => it && knownKey(it.key)); const ids = new Set(collection.map(x => x.id));
    const add = known.filter(it => !ids.has(it.id));
    ask(`Ajouter ${pl(add.length, 'carte', 'cartes')} à ta collection ?` + (j.collection.length - known.length ? ` (${pl(j.collection.length - known.length, 'non reconnue ignorée', 'non reconnues ignorées')})` : ''), 'Ajouter', () => {
    collection.push(...add); saveCol(); if (Array.isArray(j.sealed)) { const sid = new Set(sealedCol.map(x => x.id)); sealedCol.push(...j.sealed.filter(x => x && x.pid && !sid.has(x.id))); saveSealed(); } if (Array.isArray(j.decks)) { const dd = new Set(myDecks.map(x => x.id)); myDecks.push(...j.decks.filter(x => x && x.id && !dd.has(x.id))); saveDecks(); } (j.anyLang || []).forEach(k => anyLang.add(k)); save('anyLang', [...anyLang]); toast(pl(add.length, 'carte importée', 'cartes importées')); render(); });
  }).catch(() => toast("Ce fichier n'est pas une sauvegarde CallIt!"));
}

/* ---------- Rendu ---------- */
const app = document.getElementById('app');
function render(keepFocus) {
  if (!DB) return;
  document.body.dataset.face = G() ? 'galerie' : 'marche';
  // #/analyse (nom affiché depuis le 27/11, lien court partagé, guides) = écran du centrage. On réécrit l'adresse en #/centrage :
  // les modules qui lisent l'adresse eux-mêmes (redresse.js : photo à caler) ne voyaient pas l'écran, et la photo ne faisait rien.
  if (/^#\/?(analyse|analysis)(?=$|[/?])/.test(location.hash)) CTR.mode = 'analyser';
  if (/^#\/?(analyse|analysis)(?=$|[/?])/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/^#\/?(analyse|analysis)/, '#/centrage'));
  // Lien « Ouvrir dans le navigateur » depuis Facebook / Instagram (Android) : ?ouvrir=centrage, sans # (pris par l'intent)
  else if (!location.hash && /[?&]ouvrir=centrage\b/.test(location.search)) history.replaceState(null, '', location.pathname + '#/centrage');
  const { parts, q } = parseHash();
  // Bienvenue d'abord, sauf pour une fiche carte, le centrage (ouverts depuis un lien partagé : on va droit au but) ou l'écran testeur
  // Pages ouvertes exprès (30/11/2026) : le compte (Réglages), le scanner et ses suites passent avant Bienvenue. Avant, « Créer mon
  // compte » (page du lien partagé, « Ma carte », Mes analyses) montrait Bienvenue puis l'accueil : le formulaire n'apparaissait jamais.
  // Les autres pages (ex. #/scan, qui a besoin du profil) gardent Bienvenue, puis « C'est parti » y mène (wdone).
  // Première visite (30/11/2026, demande de Jérémie) : plus d'écrans de réglages avant l'accueil. Pokémon, Galerie, langues
  // de départ (la sienne, anglais, japonais) ; tout se change dans Réglages. Les 3 visiteurs sur 4 qui partaient voient tout de suite l'accueil.
  // Première ouverture (12/12/2026) : Bienvenue, Tes jeux, Tes préférés. Sauf pour une page ouverte exprès (lien partagé,
  // compte, scanner…) : on va droit au but, avec Pokémon et les langues de départ, comme depuis le 30/11.
  const direct = ['carte', 'centrage', 'testeur', 'reglages', 'scanner', 'ma-carte', 'analyses'].includes(parts[0]);
  if (!S.face && direct) { presetLangs(); S.face = 'galerie'; S.langsSet = true; saveS(); applyTheme(); }
  // Un seul visage depuis le 11/12/2026 : Marché et Joueur deviennent Galerie (les decks sont dans Ma collection > Mes decks)
  if (S.face && S.face !== 'galerie') { S.face = 'galerie'; saveS(); applyTheme(); }
  if (!S.face) { app.innerHTML = viewWelcome(); introFit(); app.dataset.r = 'bienvenue'; document.title = 'CallIt!'; return; }
  const r = parts[0] || '';
  app.dataset.r = r; delete app.dataset.apercu;
  if (r === 'carte' && ouvreJeu(jeuDeCle(parts[1]))) return;
  let html, title = 'CallIt!';
  if (r === 'recherche') { html = viewSearch(q); title = 'Recherche · CallIt!'; }
  else if (r === 'carte') { html = viewCard(parts[1], q); const c = BYKEY.get(parts[1]); if (c) title = cardName(c) + ' · CallIt!'; }
  else if (r === 'collection') { html = viewCollection(q); title = (G() ? 'Ma collection' : 'Portefeuille') + ' · CallIt!'; }
  else if (r === 'reglages') { if (q.get('compte') || (!me && !lienCompteVu && /[?&]ref=lien-analyse\b/.test(location.search) && (lienCompteVu = true))) { acctMode = q.get('compte') === 'connecter' ? 'connecter' : 'creer'; acctVoir = true; acctInconnu = ''; history.replaceState(null, '', '#/reglages'); } html = viewSettings(); title = 'Réglages · CallIt!'; }
  else if (r === 'signaler') { history.replaceState(null, '', '#/reglages'); html = viewSettings(); title = 'Réglages · CallIt!'; setTimeout(openFeedback, 60); }
  else if (r === 'langues') { html = viewLangs(); title = 'Langues · CallIt!'; }
  else if (r === 'illustrateurs') { html = viewArtists(); title = 'Illustrateurs · CallIt!'; }
  else if (r === 'illustrateur') { const nm = decodeURIComponent(parts[1] || ''); html = viewArtist(nm); title = nm + ' · CallIt!'; }
  else if (r === 'envies') { html = viewWish(); title = 'Mes envies · CallIt!'; }
  else if (r === 'decks') { html = viewDecks(); title = 'Mes decks · CallIt!'; }
  else if (r === 'importer' && window.CallItImport) { html = CallItImport.view() + barreOrdi(); title = 'Importer ma collection · CallIt!'; } // import-collection.js (13/12/2026)
  else if (r === 'classeurs' && window.CallItClasseurs) { html = CallItClasseurs.view(parts[1], parts[2]); title = 'Mes classeurs · CallIt!'; } // classeurs.js (12/12/2026)
  else if (r === 'stats') { html = viewStats() + barreOrdi(); title = 'Statistiques · CallIt!'; }
  else if (r === 'testeur') { html = viewTester(); title = 'Devenir testeur · CallIt!'; }
  else if (r === 'analyses') { html = viewMesAnalyses(); title = 'Mes analyses · CallIt!'; }
  else if (r === 'gratuit') { html = viewGratuit(); title = 'Pourquoi c’est gratuit ? · CallIt!'; }
  else if (r === 'confidentialite') { html = viewPrivacy(); title = 'Données personnelles · CallIt!'; }
  else if (r === 'scelle') { html = viewSealed(parts[1]); title = 'Produit scellé · CallIt!'; }
  else if (r === 'centrage') {
    if (q.get('partage') && 'caches' in window) { // photo reçue par « Partager → CallIt! »
      history.replaceState(null, '', '#/centrage');
      // Réponse express pour les groupes (reponse-express.js) : mesure toute seule puis « Copier la réponse »
      caches.open('callit-partage').then(c => c.match('photo').then(res => res && res.blob().then(b => { c.delete('photo'); const f = new File([b], 'photo.jpg', { type: b.type || 'image/jpeg' }); setTimeout(() => window.CallItExpress ? CallItExpress(f) : ctrLoad(f), 0); }))).catch(() => {});
    }
    html = viewCentrage(q); title = 'Centrage · CallIt!';
  }
  else if (r === 'a-grader') { html = viewAGrader(); title = 'À grader ? · CallIt!'; }
  else if (r === 'indices') { html = viewIndices(); title = 'Indices de prix · CallIt!'; }
  else if (r === 'mondeck') { if (!META) loadMeta(); html = parts[1] === 'nouveau' ? viewMyDeckNew() : viewMyDeck(decodeURIComponent(parts[1] || '')); title = 'Mes decks · CallIt!'; }
  else if (r === 'deck') { html = viewDeck(decodeURIComponent(parts[1] || '')); title = 'Deck · CallIt!'; }
  else html = expiredBanner() + (G() ? viewGalerieHome() : J() ? viewJoueurHome() : viewMarcheHome());
  const active = document.activeElement, typing = keepFocus && active && (active.id === 'q' || active.id === 'aq') ? active.id : null;
  const pos = active && active.id === 'q' ? active.selectionStart : null;
  // Pendant la frappe dans une recherche (cartes ou illustrateurs), on garde le même champ (seul le reste de la page est refait) :
  // le remplacer coupait la saisie du clavier des téléphones (espace ou lettres perdus).
  const topOf = (el, root) => { while (el && el.parentNode !== root) el = el.parentNode; return el; };
  const oldBox = typing && topOf(active, app);
  let kept = false;
  if (oldBox) {
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const nq = tmp.querySelector('#' + typing), nb = nq && topOf(nq, tmp);
    if (nb) {
      const kids = [...tmp.childNodes], i = kids.indexOf(nb);
      [...app.childNodes].forEach(n => { if (n !== oldBox) n.remove(); });
      oldBox.before(...kids.slice(0, i)); oldBox.after(...kids.slice(i + 1));
      kept = true;
    }
  }
  const hadRev = new Set([...app.querySelectorAll('[data-reveal]')].map(x => x.dataset.reveal));
  if (!kept) app.innerHTML = html;
  // Petites animations : un résultat qui apparaît (centrage, verdict « À grader ? ») se dévoile une seule fois
  app.querySelectorAll('[data-reveal]').forEach(x => { if (!hadRev.has(x.dataset.reveal)) x.classList.add('reveal'); });
  document.title = tr(title);
  if (r === 'carte' || r === 'a-grader' || r === 'scelle') loadHist(); // scellé : le relevé existe, la page restait sur « Chargement de l’historique… » (24/12/2026)
  if (r === 'indices' && !idxPret()) { window.CallItLogoAnime?.scan(app); idxPrepare(); }
  else if (r === 'indices') { if (IXFLIP && !ixPodFlip()) IXFLIP = null; if (window.idxCourbes) idxCourbes(); }
  if (r === 'indices') idxAvance();
  pokeFond(); // ne fait rien si c'est déjà prêt ou en cours
  if (r === 'carte' || r === 'scelle') loadEbay();
  if (r === 'envies') loadEbayEnvies();
  if (r === 'centrage') { const sc = document.getElementById('ctrscroll'), im = sc && sc.querySelector('img'); if (sc) { const fit = () => { CTR.ar = im.naturalWidth + ' / ' + im.naturalHeight; const a0 = CTR.asp; CTR.asp = im.naturalWidth / im.naturalHeight; if (CTR.type === 'ecard' && a0 !== CTR.asp) setTimeout(ctrSoft); sc.style.aspectRatio = CTR.ar; sc.scrollLeft = CTR.sx || 0; sc.scrollTop = CTR.sy || 0; }; if (im.complete && im.naturalWidth) fit(); else im.addEventListener('load', fit); } }
  if (r === 'centrage') { const im = document.querySelector('#ctrwrap img'); if (im) { if (im.complete) ctrLoupe(); else im.addEventListener('load', ctrLoupe); } }
  if (focusSearch) { focusSearch = false; const i = document.getElementById('q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (keepFocus && pos != null && !kept) { const i = document.getElementById('q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  if (r === 'reglages' && acctVoir) { acctVoir = false; acctOuvert = true; setTimeout(() => { const el = document.getElementById('compte'); if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - 140)); }, 40); }
  if (r === '') { vtFitNeon(); keepHome(); v3dMaj(); }
  // Illustrateurs : petite nébuleuse aux couleurs de la carte du n° 1 (12/12/2026)
  const ihs = app.querySelector('.ih-st:not([data-neb])');
  if (ihs && window.CallItAttente && CallItAttente.nebuleuse) { ihs.dataset.neb = '1'; const im = ihs.querySelector('img'); try { CallItAttente.nebuleuse(ihs, ihs.querySelector('.aa-bg'), im ? im.currentSrc || im.src : null, () => ihs.isConnected, true); } catch (e) {} }
}
/* Accueil gardé sur l'appareil : demarrage.js le remet tout de suite à la prochaine ouverture, le temps que les cartes
   soient prêtes. Gardé un peu après l'affichage (modules et traduction ont fini leur travail), seulement s'il a changé. */
let keepHomeT = 0, keptHome = '';
function keepHome() {
  const pre = window.CALLIT_PRE; if (!pre || !S.face) return;
  clearTimeout(keepHomeT);
  keepHomeT = setTimeout(() => whenIdle(() => {
    if (app.dataset.r !== '' || app.dataset.apercu || !DB) return; // l'utilisateur a changé d'écran entre-temps
    const html = app.innerHTML.replace(/(<section class="vt vn [^"]*?)(?: vn-on)?" style="([^"]*?)(?:;--vn-delay:-?\d+ms)?"/, '$1 vn-on" style="$2"') // le néon de la vitrine s'allume à chaque ouverture
      .replace(/<img class="vn-rendu"[^>]*>/, '').replace(/ v3d-ok/, '').replace(/ data-v3d="[^"]*"/, ''); // l'image 3D vit le temps de la visite : reprise de la mémoire à l'ouverture
    if (html === keptHome || html.length > 600000) return;
    try { localStorage.setItem(STORE + 'apercu', JSON.stringify({ site: pre.site, game: GAME, ui: UI, sface: S.face, corps: document.body.dataset.face, t: Date.now(), html })); keptHome = html; } catch (e) { /* appareil plein : pas d'aperçu, rien de grave */ }
  }), 1500);
}
let focusSearch = false;
let lastRoute = '', navDepth = 0, goingBack = false; // pages visitées dans l'appli : « Retour » ne sort jamais du site
/* Animations de page : la carte touchée s'agrandit vers sa fiche (View Transitions, si le navigateur sait faire),
   sinon un léger fondu à chaque changement de page. Rien si l'appareil demande moins d'animations. */

/* Passage d'un écran d'arrivée à l'autre (essais du 12/12/2026, ?anim=A, B ou C) :
   A « Carte retournée » : le contenu tourne comme une carte qu'on retourne.
   B « Plongée » : on avance dans la nébuleuse, l'ancien écran s'efface en arrière, le nouveau arrive net.
   C « Distribution » : les éléments du nouvel écran sont distribués un par un comme des cartes. */
let introBusy = false;
function introGo(d) {
  if (introBusy) return;
  const corps = document.querySelector('.intro .in-corps'), fond = document.querySelector('.intro .in-fond');
  const suite = () => {
    const avant = introStep; introStep = Math.max(0, introStep + d);
    if (window.CallItRevenus && CallItRevenus.introReset) CallItRevenus.introReset();
    window.scrollTo(0, 0); DB ? render() : introDraw(); introBusy = false; if (!calmMotion()) introEnter(d, avant);
  };
  if (INTRO_ANIM === '0' || !corps || calmMotion() || !corps.animate) return suite();
  introBusy = true;
  let a;
  if (INTRO_ANIM === 'A') a = corps.animate([{ transform: 'perspective(1000px) rotateY(0deg)', opacity: 1 }, { transform: `perspective(1000px) rotateY(${-90 * d}deg)`, opacity: .3 }], { duration: 240, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' });
  else if (INTRO_ANIM === 'D') a = corps.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
  else if (INTRO_ANIM === 'B') {
    introWarp(d);
    if (fond) fond.animate([{ transform: fond.style.transform || 'none', opacity: 1 }, { transform: `scale(${d > 0 ? 1.25 : .85})`, opacity: .6 }], { duration: 320, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' });
    a = corps.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${d > 0 ? 1.15 : .9})`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.55,0,.9,.5)', fill: 'forwards' });
  } else {
    const its = [...corps.querySelectorAll('.in-h, .in-sub, .in-li, .in-jeu, .in-search, .chip, .in-compte')];
    its.forEach((el, i) => { const [x, y, r] = introVol(i, d, .45); el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(.85)`, opacity: 0 }], { duration: 380, delay: Math.min(i, 10) * 18, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' }); });
    a = corps.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 380 + Math.min(its.length, 10) * 18 });
  }
  a.onfinish = suite;
}
// Plongée (B) : des étoiles filent vers nous depuis le centre, accélèrent puis ralentissent, au-dessus de la nébuleuse
function introWarp(d) {
  const c = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  c.className = 'in-warp'; c.width = W * dpr; c.height = H * dpr; document.body.appendChild(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const cx = W / 2, cy = H * .42, N = 70, T = 750, t0 = performance.now();
  const st = Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, r: 6 + Math.random() * Math.hypot(W, H) * .45, w: .6 + Math.random() * 1.6, v: .6 + Math.random() * .8, h: Math.random() < .25 }));
  const vit = t => Math.sin(Math.PI * Math.min(1, t)) ** 1.6; // 0 → max → 0
  let r0 = 0;
  const pas = now => {
    const t = (now - t0) / T; if (t >= 1) { c.remove(); return; }
    const v = vit(t), dr = (d > 0 ? 1 : -1) * v * 14;
    g.clearRect(0, 0, W, H);
    for (const s of st) {
      const r1 = s.r, r2 = Math.max(1, s.r + dr * s.v * (s.r / 140 + .3));
      s.r = r2; if (s.r > Math.hypot(W, H)) s.r = 4 + Math.random() * 30; if (s.r < 2) s.r = Math.hypot(W, H) * .6;
      const x1 = cx + Math.cos(s.a) * r1, y1 = cy + Math.sin(s.a) * r1, x2 = cx + Math.cos(s.a) * r2, y2 = cy + Math.sin(s.a) * r2;
      g.strokeStyle = `rgba(255,255,255,${(.35 * v).toFixed(2)})`;
      g.lineWidth = .8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}
// Distribution (C) : chaque élément part ou arrive d'un côté différent (angle d'or), avec sa propre rotation
function introVol(i, d, k) {
  const a = i * 2.39996 + (d > 0 ? 0 : Math.PI), r = (260 + (i % 3) * 90) * k;
  return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r * 1.3), Math.round(((i * 37) % 50 - 25) * k)];
}
// La question tient sur une ligne : on réduit la taille (jusqu'à 22 px), sinon elle passe à la ligne
function introFit() {
  const h = document.querySelector('.intro .in-h'); if (!h) return;
  h.style.fontSize = ''; h.style.whiteSpace = 'nowrap'; let fs = 32;
  while (h.scrollWidth > h.clientWidth + 1 && fs > 22) { fs -= 1; h.style.fontSize = fs + 'px'; }
  if (h.scrollWidth > h.clientWidth + 1) h.style.whiteSpace = '';
}
function introEnter(d, avant) {
  const corps = document.querySelector('.intro .in-corps'), fond = document.querySelector('.intro .in-fond'); if (!corps || INTRO_ANIM === '0') return;
  if (INTRO_ANIM === 'A') corps.animate([{ transform: `perspective(1000px) rotateY(${90 * d}deg)`, opacity: .3 }, { transform: 'perspective(1000px) rotateY(0deg)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1.15)' });
  else if (INTRO_ANIM === 'D') { // la question d'abord (fondu simple), puis les réponses une à une, en courbe (12/12, Jérémie : pas de plongée)
    const h = corps.querySelector('.in-h'), sub = corps.querySelector('.in-sub'); let t = 80;
    if (h && !h.children.length) { // la question apparaît avec un petit effet (3 essais : ?q=1 mots qui montent, 2 lettres qui tombent, 3 machine à écrire)
      const mots = h.textContent.split(/ +/), Q = ((location.search.match(/[?&]q=([123])/) || [])[1]) || '2'; // 2 = lettres qui tombent (choix de Jérémie, 12/12)
      if (Q === '1') {
        h.innerHTML = mots.map(w => `<span class="in-mw"><span class="in-mot">${esc(w)}</span></span>`).join(' ');
        h.querySelectorAll('.in-mot').forEach(m => { m.animate([{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: 560, delay: t, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }); t += 90; });
      } else {
        h.innerHTML = mots.map(w => `<span class="in-mot">${[...w].map(l => `<span class="in-l">${esc(l)}</span>`).join('')}</span>`).join(' ');
        const ls = [...h.querySelectorAll('.in-l')];
        if (Q === '2') ls.forEach(l => { l.animate([{ transform: 'translateY(-.7em) rotate(-8deg)', opacity: 0, offset: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateY(.06em)', offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: t, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' }); t += 32; });
        else { ls.forEach(l => { l.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: t, fill: 'backwards' }); t += 45; });
          const c = document.createElement('span'); c.className = 'in-curseur'; h.appendChild(c);
          c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, iterations: Math.ceil((t + 900) / 500), direction: 'alternate', easing: 'steps(1)' }).onfinish = () => c.remove(); }
      }
    } else if (h) { h.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: t, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' }); t += 200; }
    if (sub) sub.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: t + 120, fill: 'backwards' });
    const t0 = t + 320;
    [...corps.querySelectorAll('.in-li, .in-jeu, .in-search, .chip, .in-compte')].forEach((el, i) => {
      const [x, y, r] = introVol(i + 3, d, .8), c = Math.cos(.8), s = Math.sin(.8), mx = Math.round((x * c - y * s) * .35), my = Math.round((x * s + y * c) * .35);
      el.animate([{ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(.8)`, opacity: 0 }, { transform: `translate(${mx}px, ${my}px) rotate(${r / 3}deg) scale(.95)`, opacity: .8, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: t0 + Math.min(i, 12) * 50, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'backwards' });
    });
  } else if (INTRO_ANIM === 'B') {
    if (fond) fond.animate([{ transform: `scale(${d > 0 ? 1 : 1.3})`, opacity: 0 }, { transform: fond.style.transform || 'none', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(.1,.7,.2,1)' });
    corps.animate([{ transform: `scale(${d > 0 ? .9 : 1.1})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, delay: 80, easing: 'cubic-bezier(.15,.75,.2,1)', fill: 'backwards' });
  } else {
    const its = [...corps.querySelectorAll('.in-h, .in-sub, .in-li, .in-jeu, .in-search, .chip, .in-compte')];
    its.forEach((el, i) => { // trajet en courbe : le point du milieu est tourné de 45° par rapport au départ
      const [x, y, r] = introVol(i + 3, d, .8), c = Math.cos(.8), s = Math.sin(.8), mx = Math.round((x * c - y * s) * .35), my = Math.round((x * s + y * c) * .35);
      el.animate([{ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(.8)`, opacity: 0 }, { transform: `translate(${mx}px, ${my}px) rotate(${r / 3}deg) scale(.95)`, opacity: .8, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 950, delay: Math.min(i, 12) * 55, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'backwards' });
    });
  }
}
const calmMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
/* Fenêtres (<dialog>) refermées en douceur (12/12/2026, « pas de changement brut ») : l'ouverture est animée en CSS
   (styles.css), la fermeture ici, pour toutes les fenêtres de l'appli sans toucher à chaque écran. close(), un bouton
   de formulaire « dialog » et la touche Échap jouent un court fondu (160 ms) puis ferment vraiment : l'événement
   « close » (et la valeur choisie) arrive comme avant, juste après. Moins d'animations demandées : fermeture immédiate. */
(function dlgSortie() {
  const P = window.HTMLDialogElement && HTMLDialogElement.prototype; if (!P || P.ciDoux) return; P.ciDoux = true;
  const close0 = P.close, modal0 = P.showModal, show0 = P.show;
  const anime = d => d.open && d.isConnected && !calmMotion() && typeof d.getAnimations === 'function';
  P.close = function () {
    if (this.ciT) return; // déjà en train de se fermer
    if (!anime(this)) return close0.apply(this, arguments);
    const args = arguments; this.classList.add('dlg-sortie');
    this.ciT = setTimeout(() => { this.ciT = 0; this.classList.remove('dlg-sortie'); if (this.open) close0.apply(this, args); }, 170);
  };
  const ouvertA = new WeakMap(); // fenêtre → moment de son ouverture
  const rouvre = (f0) => function () { // rouverte pendant le fondu : on annule la fermeture
    if (this.ciT) { clearTimeout(this.ciT); this.ciT = 0; this.classList.remove('dlg-sortie'); if (this.open) return; }
    ouvertA.set(this, performance.now());
    return f0.apply(this, arguments);
  };
  P.showModal = rouvre(modal0); P.show = rouvre(show0);
  // La page change (geste retour du téléphone, lien) : une fenêtre ouverte sur la page d'avant part avec elle. « Partager » restait
  // ouverte par-dessus l'accueil (24/12/2026). Ouverte à l'instant, elle appartient à la nouvelle page : on n'y touche pas.
  const page = u => ((String(u).split('#')[1] || '').split('?')[0]).replace(/\/$/, '');
  addEventListener('hashchange', e => {
    if (page(e.oldURL) === page(e.newURL)) return;
    document.querySelectorAll('dialog[open]').forEach(d => { if (!d.ciT && performance.now() - (ouvertA.get(d) || 0) > 120) close0.call(d); });
  });
  // Bouton d'un formulaire method="dialog" : même valeur rendue que la fermeture du navigateur
  addEventListener('submit', e => {
    const f = e.target, sb = e.submitter; if (e.defaultPrevented || !f || !f.closest) return;
    const m = ((sb && sb.getAttribute('formmethod')) || f.getAttribute('method') || '').toLowerCase(); if (m !== 'dialog') return;
    const d = f.closest('dialog'); if (!d || !anime(d)) return;
    e.preventDefault(); if (sb && sb.hasAttribute('value')) d.close(sb.value); else d.close();
  });
  // Échap / retour : après les écouteurs de la fenêtre elle-même (certaines empêchent de fermer pendant un envoi)
  addEventListener('cancel', e => {
    const d = e.target; if (!(d instanceof HTMLDialogElement)) return;
    d.addEventListener('cancel', ev => { if (!ev.defaultPrevented && anime(d)) { ev.preventDefault(); d.close(); } }, { once: true });
  }, true);
  /* Bouton ou geste Retour d'Android, dans l'appli (24/12/2026, accord de Jérémie) : il ferme ce qui est ouvert par-dessus la page
     (fenêtre, menu, carte agrandie, atelier, attente de l'analyse), et la page ne bouge pas ; le suivant recule d'une page. Sans cet
     écouteur, l'appli reculait à chaque fois et la fenêtre partait avec la page. Rien ne change sur le site, où le navigateur décide. */
  const fermeDessus = () => {
    const d = [...document.querySelectorAll('dialog[open]')].filter(x => !x.ciT).sort((x, y) => (ouvertA.get(y) || 0) - (ouvertA.get(x) || 0))[0];
    if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return true; }
    if (document.querySelector('.px-atelier, .scz, .aa, .dw-wrap.open')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    const b = document.querySelector('.arr-hits.arr-on [data-arr-hit="0"]'); if (b) { b.click(); return true; }
    return false;
  };
  const App = NATIF && Capacitor.Plugins && Capacitor.Plugins.App;
  if (App && App.addListener) App.addListener('backButton', e => {
    let ferme = false; try { ferme = fermeDessus(); } catch (x) { console.error(x); }
    if (!ferme && e && e.canGoBack) history.back();
  });
})();
let vtFrom = null;
let vtRetour = null; // 13/12/2026 : la carte touchée (vignette + prix) qui grandit vers la fiche, et revient au retour
// Le navigateur remettait la position de la liste sur la fiche encore affichée au moment du retour (la fiche sautait
// avant de partir, 14/12/2026) : entre une carte ouverte depuis une liste et son retour, c'est l'appli qui place la liste
const vtDefile = m => { try { history.scrollRestoration = m; } catch (x) {} };
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('a[href^="#/carte/"]');
  const im = t && !e.target.closest('.heart') ? t.querySelector('.cimg') : null;
  vtFrom = im ? { im, px: t.querySelector('.px .num, .px b, .price, .tprice'), href: t.getAttribute('href'), y: window.scrollY } : null;
  if (im) vtDefile('manual'); // posé sur la page de la liste, avant de la quitter : le navigateur ne la replacera pas au retour
}, true);
// Dès que le doigt se pose sur une carte d'une liste, la grande image de sa fiche commence à charger : la carte peut s'envoler
// plus tôt vers la fiche (14/12/2026, « à-coup au début » relevé par Jérémie)
document.addEventListener('pointerdown', e => {
  const im = e.target.closest && e.target.closest('a[href^="#/carte/"] .cimg img[data-key]'); if (!im || im.dataset.pre) return;
  im.dataset.pre = '1'; const c = BYKEY.get(im.dataset.key); if (!c) return;
  try { const pre = new Image(); pre.decoding = 'async'; pre.src = imgSrc(c, im.dataset.lang, 'high'); } catch (x) {}
}, { capture: true, passive: true });
/* Onglets de la fiche (24/12/2026, Jérémie : « rester dans les mêmes blocs », sans à-coup) : le bloc ne bouge pas, ses anciennes
   lignes s'effacent et les nouvelles montent à leur place, en une vague de haut en bas (jamais de bloc vide) ; la pastille glisse. Réglage « moins d'animations » : changement direct. */
function ficheTabGlisse(de, vers) {
  const pans = [...app.querySelectorAll('.fc-panel')], pOld = app.querySelector('#fp-' + de), pNew = app.querySelector('#fp-' + vers), bloc = pNew && pNew.parentElement;
  const lignes = p => [...p.children].flatMap(x => x.matches('.fc-lignes') ? [...x.children] : [x]).filter(x => x.getClientRects().length);
  const montre = () => pans.forEach(p => { p.hidden = p.id !== 'fp-' + vers; if (p.hidden) p.querySelectorAll('details[open]').forEach(d => { d.open = false; }); });
  if (!pOld || !pNew || pOld === pNew || pOld.hidden || calmMotion() || !pOld.animate) return montre();
  bloc.querySelectorAll('.fc-part').forEach(x => x.remove()); // toucher rapide : la sortie précédente s'arrête là
  pans.forEach(p => p.querySelectorAll('*').forEach(x => { if (x._fc) { x._fc.cancel(); x._fc = null; } }));
  const tabs = app.querySelector('.fc-tabs'), b0 = tabs.querySelector('[data-v="' + de + '"]').getBoundingClientRect(), b1 = tabs.querySelector('[data-v="' + vers + '"]').getBoundingClientRect(), rt = tabs.getBoundingClientRect();
  const h0 = bloc.offsetHeight, haut = pOld.offsetHeight;
  // l'ancien contenu : une copie posée au même endroit, le temps de s'effacer
  const part = pOld.cloneNode(true); part.className = 'fc-part fp-' + de; part.inert = true; part.setAttribute('aria-hidden', 'true'); part.removeAttribute('id'); part.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  part.style.height = haut + 'px'; bloc.appendChild(part);
  montre();
  const y0 = bloc.getBoundingClientRect().top, vague = x => Math.max(0, Math.min(1, (x.getBoundingClientRect().top - y0) / 520)) * 230; // le moment où la vague passe sur cette ligne
  const quand = l => l.map(x => [x, vague(x)]); // toutes les mesures avant la première animation
  const sortie = quand(lignes(part)), entree = quand(lignes(pNew)); let der;
  sortie.forEach(([x, d]) => { der = x.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 130, delay: d, easing: 'ease-in', fill: 'both' }); });
  if (der) der.onfinish = () => part.remove(); else part.remove();
  const joue = (x, k, o) => { x._fc = x.animate(k, o); x._fc.onfinish = () => { x._fc = null; }; };
  entree.forEach(([x, d]) => {
    const delay = 85 + d;
    joue(x, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'none' }], { duration: 340, delay, easing: 'cubic-bezier(.22,1.3,.36,1)', fill: 'backwards' });
    x.querySelectorAll('.lg, .btn').forEach((y, j) => joue(y, [{ transform: 'scale(.8)' }, { transform: 'none' }], { duration: 300, delay: delay + 20 + j * 20, easing: 'cubic-bezier(.3,1.6,.4,1)', fill: 'backwards' }));
    x.querySelectorAll('.lc-dot').forEach((y, j, t) => joue(y, [{ scale: 0 }, { scale: 1 }], { duration: 200, delay: delay + 230 + j / t.length * 160, easing: 'cubic-bezier(.3,1.6,.4,1)', fill: 'backwards' }));
    const courbe = x.matches('.lc') && x.querySelector('svg'); if (courbe) joue(courbe, [{ transform: 'scaleY(0)', transformOrigin: 'bottom' }, { transform: 'none', transformOrigin: 'bottom' }], { duration: 380, delay, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' });
  });
  const h1 = bloc.offsetHeight; // même hauteur en général ; sinon (un pli était ouvert) le bloc se resserre et la suite l'accompagne
  if (Math.abs(h1 - h0) > 1) { bloc.style.overflow = 'clip'; bloc.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 340, easing: 'cubic-bezier(.3,.8,.3,1)' }).onfinish = () => { bloc.style.overflow = ''; }; }
  const g = document.createElement('span'); g.className = 'fc-past'; tabs.querySelectorAll('.fc-past').forEach(x => x.remove());
  Object.assign(g.style, { left: (b1.left - rt.left + tabs.scrollLeft) + 'px', top: (b1.top - rt.top) + 'px', width: b1.width + 'px', height: b1.height + 'px' });
  tabs.classList.add('fc-gl'); tabs.prepend(g);
  g.animate([{ transform: `translateX(${b0.left - b1.left}px) scaleX(${b0.width / b1.width})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.15,.4,1)' }).onfinish = () => { if (g.isConnected) { g.remove(); tabs.classList.remove('fc-gl'); } };
}
/* Fin d'une transition d'écran (24/12/2026). Deux gestes rapprochés (double appui, retour avant la fin) : le navigateur arrête la
   première transition, et sa fin retirait les classes de la seconde, qui finissait en fondu avec l'ancien écran en transparence.
   Chaque transition ne range donc que si elle est encore la dernière. Une transition refusée n'est pas une erreur : l'écran est déjà changé. */
let vtDerniere = null, vtDebut = 0;
function vtSuivre(vt, ranger, classes) {
  vtDerniere = vt; vtDebut = performance.now(); vt.ready.catch(() => {});
  const fin = () => { ranger && ranger(); if (vtDerniere !== vt) return; vtDerniere = null; const H = document.documentElement; H.classList.remove(...classes); delete H.dataset.vtSens; };
  vt.finished.then(fin, fin);
}
// Pendant une transition, le navigateur n'envoie aucun toucher à la page : on revenait d'une fiche, on touchait une autre carte et rien
// ne se passait (24/12/2026). Le toucher termine maintenant l'animation, puis arrive à sa place. Avant 0,35 s c'est un double appui :
// il reste sans effet, sinon il ouvrirait ce qui vient d'apparaître sous le doigt.
document.addEventListener('click', e => {
  const vt = vtDerniere; if (!vt || !e.isTrusted || e.target !== document.documentElement || performance.now() - vtDebut < 350) return;
  const x = e.clientX, y = e.clientY, vers = () => { const el = document.elementFromPoint(x, y); if (el && el !== document.documentElement) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y })); }; // pas el.click() : absent sur les dessins (svg)
  vt.finished.then(vers, vers); vt.skipTransition();
}, true);
const VT_CLASSES = ['vt-puces', 'vt-glisse', 'vt-fiche', 'vt-net', 'vt-seul'];
function vtClasse(c, sens) { const H = document.documentElement; H.classList.remove(...VT_CLASSES); H.classList.add(c); H.dataset.vtSens = sens; }
function pageEnter() { if (window.ogSansFondu) { window.ogSansFondu = false; return; } if (calmMotion()) return; app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
/* Où l'on en est dans les pages visitées (24/12/2026). Le geste retour du téléphone comptait comme une page de plus : l'écran glissait
   dans le mauvais sens, et la flèche ← finissait par sortir de CallIt! (retour sur Facebook). La place dans l'historique est donnée par
   le navigateur ; les plus anciens ne la donnent pas, on compare alors avec la page d'avant. */
const navPlace = () => { const x = window.navigation && window.navigation.currentEntry; return x ? x.index : -1; };
let navIci = Math.max(0, navPlace()), navBase = navIci, navPile = [location.hash || '#/'];
function navSuivre(ici, avant) { // vrai : c'est un retour en arrière
  let recule = goingBack, p = navPlace(); goingBack = false;
  if (p < 0) {
    const n = navPile.length, k = navPile.slice(0, n - 1).lastIndexOf(ici); navPile[n - 1] = avant;
    if (k >= 0 && (recule || k === n - 2)) navPile.length = k + 1; else { if (recule) navPile.length = Math.max(0, n - 2); navPile.push(ici); }
    p = navPile.length - 1;
  }
  recule = recule || p < navIci; navIci = p; navBase = ici.split('?')[0] === '#/' ? p : Math.min(navBase, p); navDepth = p - navBase;
  return recule;
}
let versArriere = false; // flèche ← sur la première page ouverte : c'est une nouvelle page, mais l'écran repart vers la droite comme un retour
let dejaGlisse = false; // l'écran a déjà glissé sous le doigt (geste retour des téléphones récents) : l'appli ne l'anime pas une deuxième fois
addEventListener('popstate', e => { dejaGlisse = !!e.hasUAVisualTransition; });
const navHaut = new Map(); // page quittée → sa hauteur, pour la retrouver au retour (elle repartait du haut quand le téléphone réduit les animations)
let pageAvant = ''; // adresse complète de la page qu'on vient de quitter
window.addEventListener('hashchange', e => {
  pageAvant = '#' + (String(e.oldURL || '').split('#')[1] || '/');
  const r = location.hash.split('?')[0], ici = location.hash || '#/', retour = navSuivre(ici, pageAvant), glisse = dejaGlisse, arriere = retour || versArriere; dejaGlisse = versArriere = false;
  if (!retour) navHaut.set(pageAvant, window.scrollY);
  if (r === '#/centrage' && r !== lastRoute) CTR.mode = 'mesurer'; // « Mesurer le centrage » ; #/analyse pose 'analyser' dans render()
  const changed = r !== lastRoute;
  const chezSoi = emprunt && (ici === emprunt.page || ONGLETS_BAS.includes(ici)); // on retrouve son jeu
  const go = () => { if (!(chezSoi && ouvreJeu(emprunt && emprunt.g))) render(); if (r !== lastRoute) { window.scrollTo(0, (retour && navHaut.get(ici)) || 0); lastRoute = r; } };
  const from = vtFrom; vtFrom = null; const yListe = from ? from.y : 0;
  const nomme = (el, n) => { if (el) el.style.viewTransitionName = n; return el; };
  // Carte de la fiche : la carte 3D sur la nébuleuse quand elle est posée (fiche-3d.js), sinon l'image simple
  const ficheEls = () => [document.querySelector('.fiche-img.f3d-on .f3d-cible') || document.querySelector('.fiche-img .cimg'), document.querySelector('.fc-price .fc-v')];
  // Attend que la fiche ait sa carte 3D (0,3 s au plus) : la carte qui vole tombe à sa vraie place, sans saut à l'arrivée
  const ficheProte = () => new Promise(res => { const t0 = performance.now(); const t = () => { if (document.querySelector('.fiche-img.f3d-on') || performance.now() - t0 > 300 || !document.querySelector('.fiche-img')) res(); else setTimeout(t, 16); }; t(); });
  // La carte ne revient à sa place que si cette place est entièrement visible (ni sous la barre du bas, ni sous l'en-tête) :
  // sinon elle part avec la fiche, au lieu de filer vers le bas de l'écran (14/12/2026, Jérémie)
  const visible = el => { if (!el) return false; const b = el.getBoundingClientRect(), bas = document.querySelector('.tabs'), lim = bas && bas.offsetParent ? bas.getBoundingClientRect().top : innerHeight; return b.width > 0 && b.top >= 48 && b.bottom <= lim - 4; };
  // Image de la carte posée à plat à la place de la carte 3D (une vraie image décodée, nette) : c'est elle qui vole
  const aPlat = f => { const im3 = f && f.classList.contains('f3d-cible') && document.querySelector('.fiche-img .f3d-f img'); if (!im3) return null;
    const plat = im3.cloneNode(); Object.assign(plat.style, { width: '100%', height: '100%', objectFit: 'cover', borderRadius: '11px', display: 'block' }); f.appendChild(plat); return plat; };
  const decode = im => im && im.decode ? Promise.race([im.decode().catch(() => {}), new Promise(r2 => setTimeout(r2, 120))]) : Promise.resolve();
  const peut = document.startViewTransition && !calmMotion() && !glisse;
  if (peut && from && document.body.contains(from.im) && r.startsWith('#/carte/')) {
    // Aller : la vignette touchée grandit jusqu'à la grande image, son prix glisse jusqu'à la cote
    nomme(from.im, 'carte'); nomme(from.px, 'cote');
    vtClasse('vt-fiche', 'd');
    let plat = null, noms = [];
    const vt = document.startViewTransition(() => { nomme(from.im, ''); nomme(from.px, ''); go(); return ficheProte().then(() => { const [f, v] = ficheEls(); noms = [f, v]; nomme(f, 'carte'); if (from.px) nomme(v, 'cote');
      plat = aPlat(f); if (plat) { if (vtDerniere === vt) document.documentElement.classList.add('vt-net'); return decode(plat); } }); });
    // On retire le nom des éléments qui l'ont reçu : si la carte 3D arrive après, ficheEls() ne rend plus les mêmes, et un nom oublié
    // sur l'image simple faisait refuser l'animation du retour (24/12/2026)
    vtSuivre(vt, () => { noms.forEach(el => nomme(el, '')); if (plat) plat.remove(); }, VT_CLASSES);
    vtRetour = { href: from.href, liste: lastRoute, y: yListe }; vtDefile('manual');
  } else if (peut && vtRetour && r === vtRetour.liste && document.querySelector('.fiche-img .cimg')) {
    // Retour : la grande image redescend à sa place dans la liste, si la ligne est à l'écran
    const back = vtRetour; vtRetour = null; vtDefile('auto'); const [f, v] = ficheEls();
    // Carte 3D : on pose son image à plat à la même place (une vraie image déjà décodée), c'est elle qui redescend dans la liste
    const plat = aPlat(f);
    const lancer = () => {
      if (location.hash.split('?')[0] !== r) { if (plat) plat.remove(); return; } // déjà reparti ailleurs pendant le décodage
      nomme(f, 'carte'); nomme(v, 'cote'); vtClasse('vt-fiche', 'g');
      let cible = [];
      const vt = document.startViewTransition(() => {
        nomme(f, ''); nomme(v, ''); go(); if (back.y) window.scrollTo(0, back.y); // la liste revient où on l'avait laissée
        const a = [...document.querySelectorAll('a[href^="#/carte/"]')].find(x => x.getAttribute('href') === back.href), im = a && a.querySelector('.cimg');
        if (visible(im)) { cible = [nomme(im, 'carte'), nomme(a.querySelector('.px .num, .px b, .price, .tprice'), 'cote')]; } else document.documentElement.classList.add('vt-seul');
      });
      // L'image à plat est retirée de la carte 3D : celle-ci est gardée (fiche-3d.js) et resservait l'image à la prochaine ouverture
      // de la même carte, posée sous la carte 3D qui tourne (Pyroli, 14/12/2026)
      vtSuivre(vt, () => { if (plat) plat.remove(); cible.forEach(el => nomme(el, '')); }, VT_CLASSES);
    };
    if (plat) decode(plat).then(lancer); else lancer();
  } else {
    if (!r.startsWith('#/carte/') && vtRetour) { vtRetour = null; vtDefile('auto'); }
    // Changement d'écran (audit des animations, 13/12/2026) : plus de page entière en fondu (cartes vues en transparence, image
    // vide au milieu, flash clair avant les écrans sombres). Le nouvel écran glisse par-dessus l'ancien, sans transparence :
    // barre du bas = dans le sens de l'onglet, sinon de la droite (et de la gauche pour « Retour »). Sans ça : petit glissé vertical.
    // Pas de glissé sous l'écran d'attente de l'Analyse (17/12/2026, Jérémie : « la page semble s'être rechargée ») : le
    // glissé capturait aussi cet écran, qui partait sur le côté et revenait.
    const sens = changed && r !== '#/signaler' && !window.ogSansFondu && !(window.CallItAttente && CallItAttente.ouvert()) ? sensPage(lastRoute, r, arriere) : '';
    if (peut && sens) {
      vtClasse('vt-glisse', sens);
      const vt = document.startViewTransition(go);
      vtSuivre(vt, null, VT_CLASSES);
    } else { go(); if (changed && r !== '#/signaler' && !glisse) pageEnter(); }
  }
});
// Sens du glissé entre deux écrans : 'd' = le nouveau arrive de la droite, 'g' = de la gauche
const ONGLETS_BAS = ['#/', '#/recherche', '#/salles', '#/collection', '#/salles/moi'];
function sensPage(de, vers, retour) {
  const n = x => (x === '' || x === '#' ? '#/' : x), a = ONGLETS_BAS.indexOf(n(de)), b = ONGLETS_BAS.indexOf(n(vers));
  if (a >= 0 && b >= 0) return b > a ? 'd' : 'g';
  return retour ? 'g' : 'd';
}

(async function start() {
  const pre = window.CALLIT_PRE || {};
  document.body.dataset.face = G() ? 'galerie' : 'marche';
  // Accueil de la dernière visite déjà remis par demarrage.js : il reste affiché le temps que les cartes soient prêtes
  // Écran d'attente : le logo animé déjà lancé par index.html continue (on n'ajoute que la phrase)
  if (!app.dataset.apercu) {
    const enCours = app.querySelector('.loading .cl-mix'), sub = `<div class="sub">${esc(F('Chargement des cartes {0}…', GI.name))}</div>`;
    if (enCours) { app.querySelector('.loading .sub')?.remove(); app.querySelector('.loading').insertAdjacentHTML('beforeend', sub); }
    else app.innerHTML = `<div class="loading"><div class="title"><span class="cl-mix" style="font-size:30px"></span></div>${sub}</div>`;
    window.CallItLogoAnime?.scan(app);
  }
  await i18nReady;
  // Accueil sans aperçu de la dernière visite : on montre tout de suite sa forme (haut de page, choix du jeu, blocs gris).
  // Ses boutons attendent les cartes (comme ceux de l'aperçu, voir demarrage.js) ; les liens et la recherche marchent.
  if (!app.dataset.apercu && S.face && (location.hash.split('?')[0] || '#/') === '#/') try { app.innerHTML = homeSkeleton(); } catch (e) {}
  // Première ouverture (17/12/2026, Jérémie : « l'écran arrive 2 fois au tout début ») : Bienvenue tout de suite, sans passer par
  // l'écran clair « Chargement des cartes ». Les cartes se chargent derrière ; « Suivant » et le choix des jeux marchent déjà.
  else if (!S.face && /^(#\/?)?$/.test(location.hash)) try { introDraw(); } catch (e) {}
  document.addEventListener('click', e => { if (!DB && e.target.closest && e.target.closest('#app button, #app [data-act], #app select') && !e.target.closest('[data-act="reload"], .intro [data-act="inext"], .intro [data-act="iback"], .intro [data-act="wjeu"]')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  let b0;
  try { b0 = await fetchGame(GAME); setGame(b0); } catch (e) {
    app.innerHTML = `<div class="loading"><div class="title">${logo(30)}</div><div class="sub">Impossible de charger les cartes. Vérifie ta connexion puis recharge la page.</div><button class="btn" data-act="reload">Recharger</button></div>`; delete app.dataset.apercu; pre.pret = performance.now(); return;
  }
  lastRoute = location.hash.split('?')[0];
  // Recherche commencée sur l'aperçu ou la forme de l'accueil, avant que les cartes soient prêtes : on la reprend
  const q0 = document.getElementById('homeq'), typed = q0 ? q0.value.trim() : '', focused = !!q0 && document.activeElement === q0;
  recordHistory(); render(); pre.pret = performance.now();
  if (typed) { focusSearch = true; location.hash = '#/recherche?q=' + encodeURIComponent(typed); }
  else if (focused) { const i = document.getElementById('homeq'); if (i) i.focus(); }
  if (sealedCol.length) loadSealed();
  if (acctReady() && (hadSession() || /[?&]code=/.test(location.search))) supa();
  // Après le premier affichage : les images de Magic, les cartes hors base (tout de suite si l'écran ouvert peut en montrer),
  // puis le texte de recherche
  chargerImages(b0);
  if (PKM) { if (/^#\/(recherche|carte\/cm|collection|envies|revente)/.test(location.hash)) loadCmExtra(b0); else whenIdle(() => loadCmExtra(b0)); }
  prepareHay(); fzWarm(); // le dictionnaire des fautes de frappe se prépare après le texte de recherche
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { // localhost : essais
    // Une nouvelle version de l'appli vient de s'installer (sw.js) : maj.js propose « Mettre à jour » si la version a changé.
    // On ne recharge plus d'office : la page ouverte continue de marcher, la nouvelle version sert à la prochaine ouverture.
    const hadSW = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && window.CallItMaj && window.CallItMaj.nouvelleCopie) window.CallItMaj.nouvelleCopie(); });
    // Prix du matin ou taux du jour arrivés en arrière-plan : appliqués sans recharger
    navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; if (d.type === 'callit-donnees') dataChanged(d.fichier); });
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
      // Ce qu'il faut garder sur l'appareil pour ouvrir l'appli tout de suite la prochaine fois, même sans réseau
      const keep = [b0.fichier, 'data/rates.json'].concat(b0.g === 'pkm' ? ['data/prix.json'] : [], UI !== 'fr' ? ['i18n/' + UI + '.json'] : []);
      if (reg.active) reg.active.postMessage({ type: 'callit-garder', fichiers: keep });
    }).catch(() => {});
  }
})();
/* Données relues en arrière-plan par le service worker et changées depuis l'ouverture (relevé des prix du matin,
   taux de change du jour) : on les applique tout de suite, sans recharger la page. */
async function dataChanged(f) {
  if (!DB) return;
  const j = await fetch(f).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!j) return;
  if (f === 'data/prix.json') {
    prixLu = j;
    const b = GAME_MEM.get('pkm'), pj = readPrices(j); // les cartes Pokémon gardées en mémoire, même si un autre jeu est affiché
    if (!b || !pj || (b.prix && pj.guide <= b.prix.guide) || pj.guide.slice(0, 19) < String(b.db.generated || '').slice(0, 19)) return;
    b.prix = pj;
    for (const c of b.db.cards) { const p = c.cm ? pj.row(c.cm, b.db.priceFields) : null; if (p) c.p = p; }
    for (const c of b.cards) c._q = c._qh = c._ix = undefined; // cotes déjà calculées avec les prix d'hier : à refaire (24/12/2026)
    if (b !== GAME_MEM.get(GAME)) { b.cache = null; return; } // listes calculées avec les anciens prix : refaites au retour
    PRIX = pj; moversCache = null; SET_TOP = null; IDX = null; PIDX = null; PETAT = null; TIDX = null; SIDX = new Map(); render(true); preparerRecherche();
  } else if (f === 'data/rates.json') {
    if (!j.rates || (RATES.date && j.date && j.date <= RATES.date)) return;
    RATES = j; render(true);
  }
}
// Pour l'appli mobile : ouvrir le centrage avec une image reçue (« Partager → CallIt! » côté Android/iOS)
// Photo reçue des applis (natif.js) : réponse express pour les groupes (reponse-express.js), sinon le centrage habituel
window.CallItCentrage = blob => { if (!blob) return; if (window.CallItExpress) return CallItExpress(blob); if (location.hash.split('?')[0] !== '#/centrage') location.hash = '#/centrage'; setTimeout(() => ctrLoad(blob instanceof File ? blob : new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' })), 50); };
