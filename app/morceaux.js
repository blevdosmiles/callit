/* CallIt! · Morceaux d'écran partagés : icônes, onglets, tuiles et lignes de cartes, petites scènes, écrans vides, dates, liens vers les guides. */
'use strict';

const ICONS = {
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7.5 12.5l2 2M10.5 9.5l1.5 1.5M13.5 6.5l2 2"/>',
  deck: '<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 3h10a2 2 0 0 1 2 2v13"/>',
  tools: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  frame: '<path d="M9 4.5l3-2.5 3 2.5"/><rect x="4.5" y="4.5" width="15" height="17.5" rx="1.5"/><rect x="8" y="8" width="8" height="10.5" rx="1"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  // Ma collection : un classeur fermé avec ses anneaux (29/11/2026, choix D ; l'ancien rappelait « copier »)
  coll: '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M8.5 2.5v19"/><path d="M4.5 7h2M4.5 12h2M4.5 17h2" stroke-width="1.6"/><rect x="11.3" y="7" width="5.4" height="7.5" rx=".8"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  chart: '<path d="M3 19l6-6 4 3 8-9"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  social: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.5-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.8 3 2.5 3.5 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  cadeau: '<path d="M3 7.5h18V11H3zM12 7.5C10 7.5 7 6.5 7.5 4.4 8 2.5 11 3 12 7.5zM12 7.5c2 0 5-1 4.5-3.1C16 2.5 13 3 12 7.5z"/><path d="M4.5 11v8.5A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V11M12 11v10"/>',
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
function tabs(cur) {
  // Barre du bas (05/12/2026, parcours repensé), sans « Profil » depuis le 26/12/2026 : il est en haut de l'accueil et dans
  // le menu ☰ ; sur ordinateur, un rond à côté du ☰. Les Réglages s'ouvrent depuis la roue de Mon profil.
  if (cur === 'reglages' || cur === 'salles/u' || cur === 'moi') cur = 'salles/moi';
  // « Accueil » n'est allumé que sur l'accueil (17/12/2026, critique) : il le restait sur la fiche, le Scanner, les Sorties…
  if (cur === '' && !/^#?\/?(\?.*)?$/.test(ADR.hash)) cur = null;
  const t = [['', 'Accueil', 'home'], ['recherche', 'Recherche', 'search'], ['salles', 'Social', 'social'], ['collection', 'Collection', 'coll']];
  return `<div class="tabs"><nav aria-label="Navigation"><a class="brand" href="#/" aria-label="CallIt!, accueil">${logo(26)}</a>${t.map(([h, l, i]) => `<a href="#/${h}" ${cur === h ? 'aria-current="page"' : ''}${h === 'salles' && window.CallItSocial && CallItSocial.neuf && CallItSocial.neuf() ? ` class="neuf" aria-label="${esc(tr('Social') + ' · ' + CallItSocial.neuf())}"` : ''}>${icon(i, 22)}<span>${l}</span></a>`).join('')}${champBarre()}<span class="tabs-end"><a class="iconbtn tabs-moi" href="#/salles/moi" ${cur === 'salles/moi' ? 'aria-current="page"' : ''} aria-label="Mon profil">${icon('user', 20)}</a><button class="iconbtn" data-act="vymenu" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></span></nav></div>`;
}
// Ordinateur : le champ « Chercher » à la place de l'onglet Recherche, qu'il ouvre (barre-haut.css ; les cartes qui en sortent : barre-haut.js)
const champBarre = () => { const t = tr(PKM ? 'Chercher une carte ou un scellé' : 'Chercher une carte'); return `<span class="bh-ch" data-noi18n data-t="${esc(t)}"><a class="bh-l" href="#/recherche" data-act="gosearch" aria-label="${esc(t)}"></a>${icon('search', 18)}<span class="bh-tx" aria-hidden="true"><span class="bh-lg">${esc(t)}</span><span class="bh-co">${esc(tr('Chercher une carte'))}</span></span></span>`; };
// Téléphone : la petite barre « Chercher » de l'accueil, entre le logo et le profil (01/01/2027, « je trouve pas comment chercher une carte »)
const champAccueil = () => `<a class="ht-ch" href="#/recherche" data-act="gosearch" aria-label="${esc(tr('Chercher une carte'))}" data-noi18n>${icon('search', 18)}<span>${esc(tr('Chercher'))}</span></a>`;
// Écrans sans barre du bas sur téléphone (Importer, Messages…) : sur ordinateur, la barre du haut reste là comme partout (24/12/2026)
const barreOrdi = () => `<div class="barre-ordi">${tabs('')}</div>`;
// Page « introuvable » (06/12/2026, impasses) : jamais un message seul, toujours un bouton pour repartir
// Petit dessin à nous pour « on ne trouve pas / ça n'a pas marché » (13/12/2026 : « un petit meme », puis « sur les cartes aussi,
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
// Adresse inconnue (02/01/2027) : « 404 », où la carte au drapeau blanc fait le zéro
const viewIntrouvable = () => `<div class="p404"><div class="p404-n" aria-hidden="true" data-noi18n><span>4</span>${oupsSvg()}<span>4</span></div><h1 class="title">${tr('Page introuvable')}</h1><a class="btn primary" href="#/">${tr('Accueil')}</a></div>${tabs('')}`;
// Écran vide « avec relief » (13/12/2026, revue des écrans : « pas des trucs plats ») : trois vraies cartes du jeu en éventail
// sur la nébuleuse, un titre, une phrase, un seul bouton vert et au plus un lien. Les cartes changent chaque jour.
function vrCartes(graine) {
  const j = Math.floor(Date.now() / 864e5) + (graine || 0);
  if (!vrCartes.memo || vrCartes.memo.n !== CARDS.length) vrCartes.memo = { n: CARDS.length, pool: CARDS.filter(c => !c.x && price(c) > 15 && imgOrder(c, 'fr').length).sort((a, b) => price(b) - price(a)).slice(0, 60) };
  const pool = vrCartes.memo.pool;
  return pool.length >= 3 ? [0, 1, 2].map(k => pool[(j * 7 + k * 19) % pool.length]) : [];
}
// « Vérifier une annonce » (29/12/2026 : « les contours semblent hasardeux ») : les traits verts étaient dessinés à 6,5 % et 5 % du
// bord, environ deux fois plus loin que la bordure d'une vraie carte, sur une carte qui changeait chaque jour (souvent sans bordure du tout).
// La scène montre maintenant, pour chaque jeu, une carte connue à bordure nette, toujours la même, et ses traits sont posés là où finit sa
// bordure, mesurée sur son image officielle (dans les 6 langues pour Pokémon). Par carte : sa clé, largeur / hauteur de l'image, puis en %
// de l'image les bords gauche, droit, haut, bas de la carte et la fin de la bordure dans le même ordre.
// Un jeu sans carte mesurée garde la carte du jour et le seul contour blanc : aucun trait vert n'est posé au jugé.
const VX_CADRES = {
  pkm: ['en:xy12:11', 245 / 337, 0, 100, 0, 100, 4, 95.9, 2.8, 97.2], // Dracaufeu, Évolutions
  mtg: ['mtg:lea:232', 488 / 680, 0, 100, 0, 100, 5.5, 94.9, 4.2, 95.3], // Black Lotus, Alpha
  op: ['op:OP-01:OP01-001', 220 / 307, 0, 100, 0, 100, 3.7, 96.1, 3.1, 97.1], // Roronoa Zoro, Romance Dawn
  ygo: ['ygo:LOB-374:LOB-E001', 220 / 321, 0, 100, 0, 100, 3.2, 96.6, 2.2, 97.6], // Dragon Blanc aux Yeux Bleus : le liseré gris-bleu du tour EST sa bordure (pas une marge de l'image), 1,9 mm
  lor: ['lor:1:42', 220 / 307, 0, 100, 0, 100, 3.9, 96.1, 3.1, 93.3], // Elsa, Esprit de l'hiver
  fab: ['fab:WTR-U:WTR150', 220 / 307, 0, 100, 0, 100, 4.5, 95.5, 3.2, 96.5] // Fyendal's Spring Tunic
};
// La scène montre l'image en « cover » dans une place de 63 × 88 : ce qui dépasse est coupé, les positions sont donc ramenées à cette place.
function vxCadre(c) {
  const f = VX_CADRES[GAME], cf = f && BYKEY.get(f[0]);
  if (!cf || !imgOrder(cf, PKM ? prefLang(cf) : 'x').length) return { c, t: [0, 100, 0, 100] };
  // Carte d'un autre format (Yu-Gi-Oh! : 59 × 86 mm) : sa place prend la largeur de son image (w), sinon « cover » rognait sa bordure du haut et du bas
  const R = 63 / 88, autre = Math.abs(f[1] / R - 1) > 0.02, kx = autre ? 1 : Math.max(1, f[1] / R), ky = autre ? 1 : Math.max(1, R / f[1]);
  return { c: cf, w: autre ? +(95 * f[1]).toFixed(1) : 0, t: f.slice(2).map((v, i) => Math.min(100, Math.max(0, +(50 + (v - 50) * (i % 4 < 2 ? kx : ky)).toFixed(2)))) };
}
// Les traits : blancs au bord de la carte (gauche, droit, haut, bas), verts à la fin de sa bordure quand elle est connue
function vxTraits(t, w) {
  const un = (cls, v, k) => `<i class="${k % 4 < 2 ? 'v' : 'h'} ${cls}" style="${k % 4 < 2 ? 'left' : 'top'}:${v}%"></i>`;
  return `<span class="vx-traits-c"${w ? ` style="--vxw:${w}px"` : ''}>${t.map((v, k) => un(k < 4 ? 'o' : 'c', v, k)).join('')}</span>`;
}
// « Mes classeurs » encore vide (02/01/2027) : un vrai classeur s'ouvre, quatre cartes se glissent dans ses pochettes, on l'incline
// pour faire jouer la lumière sur le plastique, puis tout reste en place.
// Pokémon : neuf cartes 151 gardées chez nous en une seule image, là dès l'ouverture ; les autres jeux prennent leurs propres cartes. Style : classeurs.css, .klr.
function vrClasseur() {
  const noms = new Set(), pool = PKM || !vrCartes.memo ? [] : vrCartes.memo.pool.filter(c => !noms.has(cardName(c)) && noms.add(cardName(c))), j = Math.floor(Date.now() / 864e5);
  // L'écran se redessine pendant le chargement des données : la scène reprend où elle en était, elle ne redémarre pas
  if (!vrClasseur.t || !document.querySelector('.klr')) vrClasseur.t = Date.now();
  const carte = n => PKM ? `<i class="klr-c klr-151" style="--i:${n}"></i>` : pool.length >= 9 ? `<i class="klr-c">${cimg(pool[(j * 7 + n) % pool.length], { eager: true })}</i>` : '';
  const page = (cls, de) => `<span class="klr-p ${cls}">${[0, 1, 2, 3].map(k => `<span class="klr-po" style="--k:${k}">${carte(de + k)}</span>`).join('')}<span class="klr-lu"></span></span>`;
  return `<div class="klr" aria-hidden="true" style="--t:-${Date.now() - vrClasseur.t}ms"><div class="klr-s"><span class="klr-d"></span>${page('klr-pd', 5)}<span class="klr-g"><span class="klr-in">${page('', 1)}</span><span class="klr-ex"><span class="klr-f">${carte(0)}</span></span></span><span class="klr-an"><i></i><i></i><i></i></span></div></div>`;
}
// Petite scène animée « comment ça se fait » (13/12/2026 : « des petites vidéos explicatives sur comment ça se fait »).
// Trois temps qui tournent en boucle, avec une légende par temps ; tout en CSS, avec une vraie carte du jeu choisi.
function vrDemo(kind, c) {
  if (kind === 'classeurs') return vrClasseur();
  const cadre = kind === 'annonce' ? vxCadre(c) : null; if (cadre) c = cadre.c;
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
    envies: () => `${k}<span class="vx-coeur">${icon('heart', 16)}</span>${doigt}${bulle('vx-b2', F('Ta liste'), `${icon('cadeau', 14)} ${F('Envoyée')}`)}${caps([F('Touche le cœur'), F('Envoie ta liste'), F('Un proche te l’offre')])}`,
    grader: () => `<span class="vx-flip">${k.replace('vx-k', 'vx-k vx-face')}<span class="vx-dos"><i></i></span></span><span class="vx-reg"><i></i><i></i></span>${bulle('vx-b1', F('Avant'), '52/48')}${bulle('vx-b2', F('Arrière'), '55/45')}${caps([F('On mesure l’avant'), F('Puis l’arrière'), F('On compare les prix')])}`,
    vendre: () => `${k}${bulle('vx-b1', F('Prix conseillé'), p)}${bulle('vx-b2', F('Annonce prête'), `${icon('share', 14)} ${F('Copier')}`)}${caps([F('Choisis ta carte'), F('Le bon prix'), F('L’annonce à copier')])}`,
    // Vérifier une annonce eBay (13/12/2026) : Partager dans l'appli eBay → CallIt! → cote et prix à ne pas dépasser (70 % de la cote)
    annonce: () => `${cadre.w ? k.replace('class="vx-k"', `class="vx-k" style="--vxw:${cadre.w}px"`) : k}<span class="vx-share">${icon('share', 15)}</span>${doigt}${bulle('vx-b1', F('Partager avec'), 'CallIt!')}${vxTraits(cadre.t, cadre.w)}${bulle('vx-b2', F('Centrage mesuré'), '52/48 · PSA 9')}${caps([F('Sur l’annonce, touche Partager'), F('Choisis CallIt!'), F('Centrage, cote et prix max')])}`,
  };
  return S[kind] ? `<div class="vx vx-${kind}" aria-hidden="true">${S[kind]()}</div>` : '';
}
function videRiche(o) {
  const l = o.cartes === false ? [] : vrCartes([...String(o.titre)].reduce((a, ch) => a + ch.charCodeAt(0), 0));
  const art = o.demo && l.length ? vrDemo(o.demo, l[1]) : l.length ? `<div class="vr-cartes" aria-hidden="true">${l.map((c, k) => `<span class="vr-c vr-c${k}">${cimg(c)}</span>`).join('')}</div>`
    : `<div class="vr-pic" aria-hidden="true">${o.pic || icon('coll', 34)}</div>`;
  const acts = (o.actions || []).map(([h, lab, prim, extra]) => h == null ? `<button type="button" class="btn${prim ? ' primary' : ''}"${extra || ''}>${lab}</button>` : prim ? `<a class="btn primary" href="${h}"${extra || ''}>${lab}</a>` : `<a class="linkbtn" href="${h}"${extra || ''}>${lab}</a>`).join('');
  const pts = o.points ? `<ul class="vr-pts">${o.points.map(t => Array.isArray(t) ? t : ['check', t]).map(([ic, t]) => `<li>${icon(ic, 14)}<span>${t}</span></li>`).join('')}</ul>` : '';
  const pad = o.cls === 'vr-dans' ? ['', ''] : ['<div class="pad">', '</div>'];
  return `${pad[0]}<div class="vr${o.cls ? ' ' + o.cls : ''}"><div class="vr-art">${art}</div><div class="vr-tx"><h2 class="vr-t">${o.titre}</h2>${o.texte ? `<p class="vr-p">${o.texte}</p>` : ''}${pts}<div class="vr-acts">${acts}</div></div></div>${pad[1]}`;
}
function backBtn(to) { return `<button class="iconbtn" data-act="back"${to ? ` data-to="${to}"` : ''} aria-label="Retour">${icon('back')}</button>`; }

// « dès X € » : prix bas Cardmarket (l'offre la moins chère, tous états), sinon la cote
function fromPrice(c) { const lo = pf(c, 'low'), p = lo > 0 ? lo : price(c); return p > 0 ? 'dès <b>' + eur(p) + '</b>' : 'pas encore de prix'; }
// Infos d'une vignette sur deux lignes : le set (coupé s'il est long), puis l'année ou le prix
function metaLines(meta, dr = '') {
  const p = String(meta || '').split(' · ');
  return p.length < 2 ? `<span>${dr}${esc(meta)}</span>` : `<span>${dr}${esc(p[0])}</span><span>${esc(p.slice(1).join(' · '))}</span>`;
}
function tile(c, opts = {}) {

  // Carte d'Asie : le drapeau de sa langue devant le set (avant le 29/12/2026 : « JP » ou « CN » écrit seul sur une ligne)
  const dr = c.set.reg === 'ja' && !opts.cote && !opts.badge ? `<i class="lg-pic tile-dr" aria-hidden="true">${langFlag(c.langs.length === 1 && langFlag(c.langs[0]) ? c.langs[0] : 'ja')}</i>` : '';
  const meta = opts.meta != null ? opts.meta : setName(c.set); // l'année est sur la fiche (01/01/2027, le moins de lignes possible)
  return `<a class="tile${opts.voile ? ' voile' : ''}" href="#/carte/${encodeURIComponent(c.key)}${opts.lang ? '?lang=' + encodeURIComponent(opts.lang) : ''}">${cimg(c, opts)}${heartBtn(c.key)}${opts.signe ? `<span class="nm-l"><span class="nm">${esc(cardName(c))}</span>${opts.signe}</span>` : `<span class="nm">${esc(cardName(c))}</span>`}${opts.ligne === '' ? '' : `<span class="mt">${opts.ligne || metaLines(meta, dr)}</span>`}${opts.pour ? `<span class="mt pour">${esc(opts.pour)}</span>` : ''}${opts.cote ? `<span class="from">${opts.cote}</span>` : opts.from ? `<span class="from">${fromPrice(c)}</span>` : ''}${opts.bas || ''}</a>`;
}
function langChips(c) {
  const ex = excluded(), ok = c.langs.filter(l => !ex.has(l));
  // Recherche allégée (11/12/2026) : plus de langues barrées, seulement celles que l'utilisateur garde
  // Drapeaux plutôt que les codes de langue (11/12/2026) ; le code reste là où il n'y a pas de drapeau
  return `<span class="langs">${(ok.length ? ok : c.langs).map(l => langFlag(l) ? `<span class="lg fl ${ex.has(l) ? 'off' : ''}" title="${esc(tr(LANG[l].name))}" aria-label="${esc(tr(LANG[l].name))}">${langFlag(l)}</span>` : `<span class="lg ${ex.has(l) ? 'off' : ''}" title="${esc(tr(LANG[l].name))}">${LANG[l].short}</span>`).join('')}</span>`;
}
// Fiche carte, onglet Infos : toucher une langue montre le nom du set et l'image dans cette langue (demande du 05/12/2026).
// Le set garde son nom anglais quand il n'est jamais sorti dans cette langue (ex. Southern Islands, Legendary Collection).
function ficheLangChips(c, sel) {
  const ex = excluded();
  return `<span class="langs fc-langs" role="group" aria-label="${esc(tr('Langues'))}">${c.langs.map(l => `<button type="button" class="lg${ex.has(l) ? ' off' : ''}${l === sel ? ' on' : ''}" data-act="flang" data-key="${esc(c.key)}" data-v="${l}" title="${esc(LANG[l].name)}" aria-pressed="${l === sel}" aria-label="${esc(tr(LANG[l].name))}">${langFlag(l) || LANG[l].short}</button>`).join('')}</span>`;
}
function lineRow(c, muted, sous) {
  const p = price(c);
  return `<a class="line ${muted ? 'muted' : ''}" href="#/carte/${encodeURIComponent(c.key)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b>${sous ? '' : `<span class="set2">${esc(setName(c.set))}</span>`}<span class="meta">${sous ? sous.html || esc(sous) : esc(numCode(c))}${langChips(c)}</span></span><span class="px"><b class="num">${p != null ? eurC(p) : '—'}</b><span>${p != null ? (pf(c, 'low') > 0 ? 'dès ' + eur(pf(c, 'low')) : '') : 'pas de cote'}</span></span></a>`;
}
// Rubrique Guides du site (pages générées par outils/pages_seo.py), selon la langue de l'appli
const GUIDES_DIR = { fr: 'fr/guides', it: 'it/guide', en: 'en/guides', de: 'de/ratgeber', es: 'es/guias' };
// Guides placés là où ils servent (30/11/2026) : adresse d'un guide dans la langue de l'appli (même « id » que guides/<langue>/*.html).
// Sans traduction dans la langue de l'appli : l'anglais, sinon le français.
const GUIDE_SLUG = {
  'valeur-carte': { fr: 'valeur-carte-pokemon', it: 'quanto-vale-carta-pokemon', en: 'pokemon-card-value', de: 'pokemon-karten-wert', es: 'cuanto-vale-carta-pokemon' },
  'fausse-carte': { fr: 'fausse-carte-pokemon', it: 'carte-pokemon-false', en: 'fake-pokemon-cards', de: 'fake-pokemon-karten-erkennen', es: 'cartas-pokemon-falsas' },
  gradation: { fr: 'faire-grader-cartes-pokemon', it: 'gradare-carte-pokemon', en: 'grading-pokemon-cards', de: 'pokemon-karten-graden', es: 'gradear-cartas-pokemon' },
  'estimer-note-psa': { fr: 'estimer-note-psa-carte-pokemon', it: 'stimare-voto-psa-carta-pokemon', en: 'estimate-psa-grade-pokemon-card' },
  vendre: { fr: 'vendre-cartes-pokemon', it: 'vendere-carte-pokemon', en: 'sell-pokemon-cards', de: 'pokemon-karten-verkaufen', es: 'vender-cartas-pokemon' },
  'selection-accessoires': { fr: 'selection-accessoires-cartes', it: 'selezione-accessori-carte', en: 'card-accessories-selection', de: 'sammelkarten-zubehoer', es: 'material-cartas-coleccionables' }
};
function guideHref(id) {
  const s = GUIDE_SLUG[id] || {}, l = s[UI] ? UI : s.en ? 'en' : 'fr';
  // Appli du téléphone : dans l'écran #/guide/… (guide.js), le lien vers le site faisait sortir de l'appli (01/01/2027)
  return (NATIF ? '#/guide/' : '/') + (s[l] ? `${GUIDES_DIR[l]}/${s[l]}.html` : `${GUIDES_DIR[UI] || 'fr/guides'}/`);
}
// Une ligne « Guides » avec un ou plusieurs liens [id, titre] (Pokémon seulement : les guides parlent de Pokémon)
function guideLinks(list) {
  if (!PKM || !list.length) return '';
  return `<div class="guide-links small"><span class="guide-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg></span><span>${F('Guide : {0}', list.map(([id, t]) => `<a href="${guideHref(id)}">${tr(t)}</a>`).join(' · '))}</span></div>`;
}
const fdate = s => `<time>${esc(fmtDate(s))}</time>`;
function fmtDate(s) { if (!s) return '—'; const d = new Date(s.slice(0, 10) + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }); }
/* Un bouton ne s'agrandit et ne rétrécit jamais (règle du 24/12/2026). Bouton à deux états : ses deux textes sont l'un sur l'autre,
   l'absent invisible ; il a la place du plus long et la garde, dans les 5 langues. */
const bi = (etat, non, oui) => `<span class="bi"><span${etat ? ' class="bi-x" aria-hidden="true"' : ''}>${non}</span><span${etat ? '' : ' class="bi-x" aria-hidden="true"'}>${oui}</span></span>`;
// « Voir plus (258 restants) » : la place du plus grand nombre, celui du départ
const voirPlus = (reste, total, txt = n => `Voir plus (${n.toLocaleString(LOCALE)} restants)`) => bi(false, txt(reste), txt(total));
