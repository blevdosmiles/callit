/* CallIt! · Réglages et mémoire de l'appareil : langues, états, pays, thème, et tout ce qui est gardé (load, save, S, collection). */
'use strict';

/* ---------- Réglages et stockage local ---------- */
const STORE = 'callit.v1.';
const load = (k, d) => { try { const v = localStorage.getItem(STORE + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
let prochesN = 0; // listes de la collection enregistrées : app/proches.js les trie de nouveau
const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch (e) { toast("Impossible d'enregistrer sur cet appareil"); } if (k === 'collection' || k === 'wish' || k === 'sealed') prochesN++; synchroSuit(k); };
// Une clé qui suit le compte vient de changer (sa liste et la suite : app/synchro.js, chargé après)
function synchroSuit(k) { if (synchroSuit.cles && synchroSuit.cles.has(k)) synchroBientot(); }
// Sécurité : les éléments de la collection peuvent venir d'un fichier importé ou du compte. On remet chaque champ
// au bon type (nombres pour les quantités et prix, identifiants simples) avant de les afficher.
const SAFE_ID = v => String(v == null ? '' : v).replace(/[^\w.:-]/g, '').slice(0, 80);
const NUMV = (v, d) => { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : d; };
function cleanRow(o, kind) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const r = Object.assign({}, o); r.id = SAFE_ID(o.id); if (!r.id) return null;
  for (const k of ['folder', 'from', 'pour']) if (k in r) r[k] = SAFE_ID(r[k]);
  for (const k of ['lang', 'cond', 'cur']) if (k in r && r[k] != null) r[k] = String(r[k]).replace(/[^\w-]/g, '').slice(0, 12);
  if ('qty' in r) r.qty = Math.max(1, Math.round(NUMV(r.qty, 1)));
  for (const k of ['paid', 'max', 'val', 'goal']) if (k in r) r[k] = r[k] == null || r[k] === '' ? null : NUMV(r[k], null);
  if ('ana' in r) { const a = o.ana, n = v => { const x = NUMV(v, 0); return x >= 1 && x <= 10 ? x : null; }; r.ana = a && typeof a === 'object' && n(a.n) ? { n: n(a.n), sn: [0, 1, 2, 3].map(i => n((a.sn || [])[i])) } : null; }
  if ('sn' in r) r.sn = Array.isArray(o.sn) ? [0, 1, 2, 3].map(i => String(o.sn[i] == null ? '' : o.sn[i]).slice(0, 4)) : null;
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
// Langues de quelques tirages spéciaux de Magic : un nom à l'écran, mais pas de ligne dans les Réglages.
// Sans elles, ces cartes ne s'ouvraient pas (25/12/2026)
const LANGS_RARES = [
  ['ph', 'Phyrexian', 'PHY'], ['tlh', 'Klingon', 'KLI'], ['qya', 'Quenya', 'QUE'], ['dw', 'Nain', 'NAI'], ['ru', 'Russe', 'RU'],
  ['grc', 'Grec ancien', 'GRC'], ['he', 'Hébreu', 'HE'], ['sa', 'Sanskrit', 'SA'], ['ar', 'Arabe', 'AR'], ['la', 'Latin', 'LA']
];
const LANG = Object.fromEntries([...LANGS, ...LANGS_RARES].map(([c, n, s]) => [c, { name: n, short: s }]));
// La base Magic note le chinois autrement que nous
const LANG_MTG = { zhs: 'zh-cn', zht: 'zh-tw' };
const LANG_OF = { en: 'anglaise', fr: 'française', de: 'allemande', es: 'espagnole', it: 'italienne', pt: 'portugaise', ja: 'japonaise', ko: 'coréenne', 'zh-tw': 'chinoise (trad.)', 'zh-cn': 'chinoise (simpl.)', th: 'thaïe', id: 'indonésienne' };
const ASIA = new Set(['ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id']);
const ASIA_NOTE = 'Port et douane en plus';

const CONDS = [['MT', 'Mint'], ['NM', 'Near Mint'], ['EX', 'Excellent'], ['GD', 'Good'], ['LP', 'Light Played'], ['PL', 'Played'], ['PO', 'Poor']];
/* États en couleur, du vert (Mint) au rouge foncé (Poor), mêmes teintes que le guide des états (scan-continu.js) ; le texte reste écrit (04/12/2026) */
const COND_COL = { MT: '#0a7a44', NM: '#368439', EX: '#8aa833', GD: '#c99a12', LP: '#d9761f', PL: '#cc4b2e', PO: '#a8261d' };
// Note PSA probable d'un état écrit par le vendeur (validé le 29/12/2026) : pas de table officielle, « à peu près »
const COND_PSA = { MT: [9, 10], NM: [7, 9], EX: [5, 7], GD: [4, 6], LP: [3, 5], PL: [2, 3], PO: [1, 1] };
const psaDe = k => { const r = COND_PSA[k]; return !r ? '' : r[0] === r[1] ? 'PSA ' + r[0] : F('PSA {0} à {1}', r[0], r[1]); };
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
/* Un état s'écrit toujours avec sa pastille de couleur et une langue avec son drapeau, partout dans l'appli (29/12/2026 :
   « les états qui traînent sans la couleur NM ou les langues sans le drapeau »). Ces fonctions rendent du HTML déjà protégé,
   dans un <i> : bien des listes mettent chaque <span> sur sa ligne (.line .mid span, .tile .mt > span).
   Les menus <select> d'états ou de langues reçoivent leur pastille ou leur drapeau tout seuls (choix.js). */
const etatNom = k => (CONDS.find(x => x[0] === k) || ['', k || ''])[1];
const etatH = (k, long) => (COND_COL[k] ? `<i class="cnd-t">${condDot(k)}${esc(long ? tr(etatNom(k)) : k)}</i>` : esc(long ? tr(etatNom(k)) : k || ''));
const langueH = l => (LANG_FLAG[l] ? `<i class="lg-pic" role="img" title="${esc(tr(LANG[l].name))}" aria-label="${esc(tr(LANG[l].name))}">${LANG_FLAG[l]}</i>` : esc(LANG[l] ? LANG[l].short : l || ''));
// Exemplaire d'une collection : « PSA 9 » pour une carte gradée, sinon son état ; « reverse » à la suite
const exEtatH = it => [it.grader ? esc((it.grader + ' ' + (it.grade || '')).trim()) : etatH(it.cond), it.rev ? 'reverse' : ''].filter(Boolean).join(' · ');
const exH = it => (langueH(it.lang) + ' ' + exEtatH(it)).trim(); // un exemplaire : son drapeau puis son état, sans point entre les deux
const etatsH = e => (e.k === e.k2 ? etatH(e.k) : etatH(e.k) + '/' + etatH(e.k2)); // état trouvé par l'analyse (ctrEtat) : « NM/EX » entre deux états, chacun sa pastille
// Ce que filtre un lien vers les offres : « 🇫🇷 ● NM ou mieux » ; toutes : ce qui s'écrit sans langue choisie
const filtreH = (l, k, toutes) => [l ? langueH(l) : esc(toutes), k === 'MT' ? etatH(k, true) : `<i class="cnd-t">${condDot(k)}${F('{0} ou mieux', esc(k))}</i>`].join(l ? ' ' : ' · ');
const COND_RANK = Object.fromEntries(CONDS.map(([c], i) => [c, i]));
const GRADERS = ['PSA', 'CGC', 'BGS', 'PCA', 'AP Grading', 'Autre'];
const SOUS_NOTES = ['Centrage', 'Coins', 'Bords', 'Surface']; // les 4 notes d'une carte gradée, facultatives (it.sn), écrites sur l'étiquette du slab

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
  face: null,                 // null tant que l'écran Bienvenue n'a pas été passé, puis 'galerie'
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
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#0c0d0c' : '#eeede2'; // clair : le haut du « Mousse, cannelle » (--ciel, styles.css)
}
applyTheme();
if (darkMQ) (darkMQ.addEventListener ? darkMQ.addEventListener('change', applyTheme) : darkMQ.addListener(applyTheme));
