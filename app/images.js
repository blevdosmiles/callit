/* CallIt! · Images des cartes : où les prendre, et quoi montrer quand il en manque une. */
'use strict';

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
// Vieilles cartes (avant mi-2003) : l'image anglaise, les scans français étant souvent penchés ou ternes. Set de Base : ses 102 images françaises,
// regardées une par une le 01/01/2027, sont belles ; un lecteur français les voit donc, comme pour les sets récents.
const FR_BEAUX = new Set(['base1']);
const frBelle = (c, l) => l === 'fr' && c.set.reg === 'en' && FR_BEAUX.has(c.set.id);
function imgOrder(c, want, force) {
  if (c.x) return c.cc && !imgBad.has(c.key + '|cc') ? ['cc'] : [];
  if (!PKM) return c.im ? ['x', ...(DB.fullImage ? ['t'] : [])].filter(l => !imgBad.has(c.key + '|' + l)) : [];
  const base = c.set.reg === 'en' ? ['en', 'fr', 'es', 'it', 'pt', 'de'] : ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn'];
  const m = imgMask(c);
  const okL = m == null ? base : base.filter((l, i) => m & (1 << i));
  const pref = force ? [force] : isVintage(c) ? (frBelle(c, want) ? ['fr', 'en'] : ['en']) : [want, S.nameLang, ...visibleLangs(c)];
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
// L'étiquette d'une image (photo d'un exemplaire comprise, collection.js) : une langue par son drapeau, sinon son code
const badgeH = b => { const l = b && LANG[b]; return !b ? '' : l && langFlag(b) ? `<span class="badge fl" role="img" title="${esc(tr(l.name))}" aria-label="${esc(tr(l.name))}">${langFlag(b)}</span>` : `<span class="badge">${esc(l ? l.short : b)}</span>`; };
function cimg(c, opts = {}) {
  const own = opts.it ? colExtra('photo', opts.it, c, opts) : ''; if (own) return own; // la photo de mon exemplaire, si j'en ai pris une (collection.js)
  const want = PKM ? opts.lang || prefLang(c) : 'x';
  const q = opts.big ? 'high' : 'low';
  const order = imgOrder(c, want, opts.force);
  const first = order[0];
  const badge = badgeH(opts.badge);
  const label = esc(cardName(c));
  const max = opts.max ? `<span class="cimg-max num">${esc(opts.max)}</span>` : ''; // Mes envies : mon prix max, en étiquette sur la carte
  if (!first) return `<div class="cimg noimg">${badge}${max}<div class="ph">${label}<br>image indisponible</div></div>`;
  return `<div class="cimg" data-want="${esc(want)}"><img loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async" alt="${label}" src="${imgSrc(c, first, q)}" data-key="${esc(c.key)}" data-q="${q}" data-lang="${esc(first)}" data-order="${esc(order.join(','))}">${badge}<div class="ph">${label}</div><span class="fallback"></span>${max}</div>`;
}
// L'image seule, sans le cadre de cimg (petites vignettes) : mêmes secours, une autre langue puis une autre source (24/12/2026)
function imgNue(c, plus = ' alt=""', q = 'low', langue) {
  const o = imgOrder(c, PKM ? langue || prefLang(c) : 'x'); if (!o.length) return '';
  return `<img src="${esc(imgSrc(c, o[0], q))}" loading="lazy" decoding="async" data-key="${esc(c.key)}" data-q="${q}" data-lang="${esc(o[0])}" data-order="${esc(o.join(','))}"${plus}>`;
}
// Sets japonais dont CardCorpus n'a que les images chinoises (30 ans, vérifié à l'œil le 26/12/2026) : le Dracaufeu chinois était marqué japonais
const CC_LANGUE = { M6a: 'zh-cn' };
function fbLabel(fb, short, long) {
  const l = short.toLowerCase(), dr = langFlag(l); // une langue : son drapeau (26/12/2026)
  fb.classList.toggle('fl', !!dr);
  if (dr) fb.innerHTML = dr; else fb.textContent = short;
  if (long) { const t = typeof tr === 'function' ? tr(long) : long; fb.title = t; fb.setAttribute('aria-label', t); } else { fb.removeAttribute('title'); fb.removeAttribute('aria-label'); }
}
function markFallback(img) {

  const box = img.parentElement, want = box.dataset.want, cu = img.dataset.lang === 'url' ? BYKEY.get(img.dataset.key) : null, got = cu ? urlLang(cu) : img.dataset.lang;
  if (got === 'x' || got === 't') return;
  const fb = box.querySelector('.fallback');
  if (got[0] === '@') { // image prêtée par la même carte d'un autre set : on le dit toujours
    const c = BYKEY.get(img.dataset.key), o = c && altCard(c), l = got === '@ptcg' ? 'en' : got === '@cc' ? (o && CC_LANGUE[o.set.id] || (o && o.set.reg === 'en' ? 'en' : 'ja')) : got.slice(1);
    box.classList.add('fb'); box.classList.toggle('fb-langue', !!(o && c && o.set.reg !== c.set.reg));
    // Une pastille courte sur l'image (« EN », « autre set ») ; la phrase entière au survol et pour les lecteurs d'écran
    // Collection Classique (réimpression à tampon anniversaire) : l'image prêtée est celle de la carte d'origine, sans le tampon.
    // « autre set » laissait croire à une mauvaise version (Raikou 30ᵉ, 14/12/2026)
    if (fb && c && c.set && TAMPON_SETS.has(c.set.id) && o && o.set.reg === c.set.reg) fbLabel(fb, 'sans tampon', 'image de la carte d’origine, sans le tampon anniversaire');
    else if (fb) fbLabel(fb, o && o.set.reg !== c.set.reg ? l.toUpperCase() : 'autre set', o && o.set.reg !== c.set.reg ? 'image de la version ' + (LANG_OF[l] || l) : 'image d’un autre set');
    return;
  }
  if (got === 'cc') { // l'image de la carte elle-même, dans sa langue (sauf CC_LANGUE)
    const c = BYKEY.get(img.dataset.key), l = c && CC_LANGUE[c.set.id];
    box.classList.toggle('fb', !!l); box.classList.toggle('fb-langue', !!l); if (fb) fbLabel(fb, l || '', l ? 'image de la version ' + LANG_OF[l] : ''); return;
  }
  box.classList.toggle('fb', want !== got);
  box.classList.toggle('fb-langue', want !== got); // simple écart de langue de l'image : caché sur les tuiles de Ma collection (17/12/2026), qui portent déjà la langue de mon exemplaire
  if (fb) { const g = got === 'ptcg' ? (want === 'en' ? '' : 'en') : want !== got ? got : ''; fbLabel(fb, g.toUpperCase(), g ? 'image de la version ' + (LANG_OF[g] || g) : ''); }

  if (got === 'ptcg') box.classList.toggle('fb', want !== 'en');
}
document.addEventListener('load', e => {
  if (e.target.classList && e.target.classList.contains('img-attend')) e.target.classList.remove('img-attend');
  if (e.target.dataset && e.target.dataset.yp) e.target.classList.contains('vu') ? YEAR_VU.add(e.target.dataset.yp) : yearPop(e.target.closest('.year-pics'));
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
