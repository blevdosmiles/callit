/* CallIt! · Illustrateurs : la liste, la page de chacun, ceux que je suis. */
'use strict';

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
// Nombre de cartes d'un illustrateur, sans calculer la cote de toutes les cartes de tous les autres (fiche d'une carte)
function nbSignees(i) {
  if (artistsIdx) return (artistsIdx.list.find(a => a.idx.has(i)) || {}).n;
  const nom = DB.ills[i]; if (!nom || /^(n\/a|none|unknown)$/i.test(nom.trim())) return 0;
  const k = illKey(nom), memes = new Set(); DB.ills.forEach((x, j) => { if (x && (j === i || illKey(x) === k)) memes.add(j); });
  let n = 0; for (const c of CARDS) if (memes.has(c.i)) n++;
  return n;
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
  // Le même bloc en tête dans les trois tris : la liste reste à sa place. « A à Z » garde l'illustrateur le plus populaire
  const hero = q || !rows.length ? null : artistSort === 'az' ? list.reduce((m, a) => (a.value > m.value ? a : m)) : rows[0];
  const html = rows.map((a, i) => {
    if (hero === a && artistSort !== 'az') return '';
    const c = a.top || a.topAny; const L = /[a-z]/.test(a.key[0]) ? a.key[0].toUpperCase() : '#';
    const head = artistSort === 'az' && L !== letter ? (letter = L, `<div class="small letter" style="font-weight:700;padding:10px 4px 0">${esc(L)}</div>`) : '';
    return head + `<a class="line artist" href="${artistHref(a.name)}"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${artistSort === 'pop' && !q ? (i + 1) + '. ' : ''}${esc(a.name)}</b><span>${esc(cardName(c))}</span><span>${esc(setName(c.set))}</span></span><span class="px"><b class="num" style="font-size:var(--t-m)">${venteP(c) > 0 ? eurC(venteP(c)) : '—'}</b><span>${F(a.n > 1 ? '{0} cartes' : '{0} carte', a.n)}</span></span></a>`;
  }).join('');
  return `<div class="top top-start">${backBtn()}<h1 class="title">Illustrateurs</h1></div>
  <div class="pad" style="padding-top:4px"><label for="aq" class="sr">Chercher un illustrateur</label><input id="aq" class="search" type="search" autocomplete="off" placeholder="Chercher un illustrateur…" value="${esc(artistQ)}"></div>
  <div class="pad chips scroll" style="padding-top:12px;padding-bottom:4px">${sorts.map(([k, l]) => `<button class="chip ${artistSort === k ? 'on' : ''}" data-act="asort" data-v="${k}">${l}</button>`).join('')}</div>
  ${suivisVus.length && !q ? `<div class="pad stack" style="gap:8px;margin-top:6px"><div class="small" style="font-weight:600">${tr('Mes artistes')}</div><div class="chips wrap">${suivisVus.map(f => `<a class="chip"${isFollowed(f) ? '' : ' style="opacity:.45"'} href="${artistHref(f)}">${esc(f)}</a>`).join('')}</div></div>` : ''}
  <p class="pad small ill-tri"${artistSort === 'pop' ? '' : ' style="visibility:hidden" aria-hidden="true"'}>Classés par cote totale de leurs cartes sur Cardmarket.</p>
  ${hero ? artistHero(hero, artistSort === 'pop') : ''}
  <div class="list artists">${html || '<div class="note">Aucun illustrateur trouvé.</div>'}</div>
  ${total > artistShown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="amore">${voirPlus(total - artistShown, total)}</button></div>` : ''}${tabs('')}`;
}

// N° 1 du classement en vitrine : sa carte la plus chère en grand, ses 4 suivantes à côté (une par nom de carte)
function artistHero(a, rang) {
  const seen = new Set(), best = [];
  CARDS.filter(c => a.idx.has(c.i) && venteP(c) > 0).sort((x, y) => venteP(y) - venteP(x)).forEach(c => { const k = c.n.en; if (best.length < 5 && !seen.has(k)) { seen.add(k); best.push(c); } });
  if (!best.length) return '';
  const [top, ...rest] = best, href = c => '#/carte/' + encodeURIComponent(c.key);
  return `<section class="ill-hero pad"><div class="ih-in"><div class="aa-bg" aria-hidden="true"></div>
    <div class="ih-st"><a class="ih-big" href="${href(top)}">${cimg(top, { big: true })}</a></div>
    <div class="ih-txt">
      <h2 class="ih-name"><a href="${artistHref(a.name)}">${rang ? '1. ' : ''}${esc(a.name)}</a></h2>
      <p class="ih-sub">${F('{0} cartes · cote totale {1}', a.n, eur(a.value))}</p>
      <p class="ih-max"><a href="${href(top)}">${esc(cardName(top))}</a> <span>${esc(setName(top.set))}</span> <b class="num">${eurC(venteP(top))}</b></p>
      ${rest.length ? `<div class="ih-row">${rest.map(c => `<a href="${href(c)}" title="${esc(cardName(c))}">${cimg(c)}<span class="num">${eurC(venteP(c))}</span><span class="ih-t"><span class="ih-n">${esc(cardName(c))}</span><span class="ih-s">${esc(setName(c.set))}</span></span></a>`).join('')}</div>` : ''}
      <div class="ih-btns"><a class="btn primary" href="${artistHref(a.name)}">${tr('Voir ses cartes')}</a>${followBtn(a.name).replace(' primary', '')}</div>
    </div></div></section>`;
}
/* Fiche d'un illustrateur : ses cartes, ses plus belles, celles qui me manquent ; « Suivre » (gardé sur l'appareil) */
let follows = load('follows', []).filter(x => typeof x === 'string').slice(0, 200);
const isFollowed = name => follows.some(f => illKey(f) === illKey(name));
// « Mes artistes » en haut des Illustrateurs : la liste de l'arrivée sur la page (hashchange) ; « Suivre » n'y ajoute pas une ligne qui pousse tout
let suivisVus = follows.slice();
function toggleFollow(name) {
  if (isFollowed(name)) follows = follows.filter(f => illKey(f) !== illKey(name));
  else { follows.push(name); toast(F('Tu suis {0}', name)); }
  save('follows', follows); render();
}
const artistHref = name => '#/illustrateur/' + encodeURIComponent(name);
function followBtn(name, small) {
  const on = isFollowed(name);
  return `<button class="btn${small ? ' small' : ''}${on ? '' : small ? ' primary ink' : ' primary'} followbtn" data-act="follow" data-v="${esc(name)}" aria-pressed="${on}">${bi(on, '+ ' + tr('Suivre'), icon('check', 16) + tr('Suivi'))}</button>`;
}
// Liens officiels des artistes (data/artistes.json, vérifiés à la main) : chargés à la première fiche ouverte
let ARTLINKS = null, artLinksP = null;
const loadArtLinks = () => artLinksP || (artLinksP = fetch('data/artistes.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(d => {
  ARTLINKS = {}; for (const [k, v] of Object.entries(d)) if (k[0] !== '_') ARTLINKS[illKey(k)] = v;
  if (location.hash.startsWith('#/illustrateur/')) render(); // arrivés après l'écran
}));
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
  const genre = window.CallItStyle ? CallItStyle.artiste(a.name) : '';
  const best = all.filter(hasImg).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 6);
  const sorts = [['prix', 'Plus chères'], ['recent', 'Plus récentes'], ['ancien', 'Plus anciennes']];
  const SORT = { prix: (x, y) => (price(y) || 0) - (price(x) || 0), recent: (x, y) => (y.set.date || '').localeCompare(x.set.date || ''), ancien: (x, y) => (x.set.date || '9').localeCompare(y.set.date || '9') };
  const list = (artMissing ? all.filter(c => !mine.has(c.key)) : all).slice().sort(SORT[artSort]);
  const shownList = list.slice(0, artShown);
  window.CallItListe = { page: location.hash, cles: () => list.map(c => c.key) }; // d'une carte à la suivante (carte-suivante.js)
  return `<div class="top">${backBtn()}<h1 class="title">${esc(a.name)}</h1></div>
  <div class="artist-head pad">
    <div class="artist-id">
      <p class="sub artist-facts">${F(a.n > 1 ? '{0} cartes' : '{0} carte', a.n)}${years.length ? ' · ' + (years[0] === years[years.length - 1] ? years[0] : years[0] + '–' + years[years.length - 1]) : ''}${owned ? ' · ' + F(owned > 1 ? '{0} dans ma collection' : '{0} dans ma collection', owned) : ''}${genre ? ' · ' + genre : ''}</p></div>
    ${followBtn(a.name)}
  </div>
  ${artistLinks(a)}
  ${best.length >= 3 ? `<div class="sect"><h2 class="h2">${tr('Ses cartes les plus cotées')}</h2></div><div class="hrow hero artist-best" style="padding-bottom:2px">${best.map(c => tile(c, { big: true, eager: true, meta: setName(c.set) + (price(c) ? ' · ' + eurC(price(c)) : '') })).join('')}</div>` : ''}
  <div class="sect between"><h2 class="h2">${tr('Toutes ses cartes')}</h2><span class="sub">${list.length.toLocaleString(LOCALE)}</span></div>
  <div class="pad chips scroll" style="padding-bottom:12px">${sorts.map(([k, l]) => `<button class="chip${artSort === k ? ' on' : ''}" data-act="artsort" data-v="${k}">${tr(l)}</button>`).join('')}<button class="chip${artMissing ? ' on' : ''}" data-act="artmissing" aria-pressed="${artMissing}">${tr('Celles que je n’ai pas')}</button></div>
  ${shownList.length ? `<div class="grid">${shownList.map(c => tile(c, { meta: setName(c.set) + ' · ' + (price(c) ? eurC(price(c)) : year(c.set)) })).join('')}</div>` : `<div class="pad"><div class="note">${tr('Tu as toutes ses cartes.')}</div></div>`}
  ${list.length > artShown ? `<div class="pad" style="margin-top:14px"><button class="btn" data-act="artmore">${voirPlus(list.length - artShown, list.length, n => F('Voir plus ({0})', n))}</button></div>` : ''}
  <div style="height:20px"></div>${tabs('')}`;
}
/* Accueil : les cartes récentes des artistes suivis, celles que je n'ai pas */
function followedBlock() {
  if (!follows.length) return '';
  const idx = artistIndex(), mine = new Set(collection.map(it => it.key)), set = new Set();
  for (const f of follows) { const a = idx.byKey.get(illKey(f)); if (a) a.idx.forEach(i => set.add(i)); }
  const cs = CARDS.filter(c => set.has(c.i) && !mine.has(c.key) && hasImg(c) && !isHidden(c)).sort((x, y) => (y.set.date || '').localeCompare(x.set.date || '')).slice(0, 12);
  if (!cs.length) return '';
  return `<div class="sect between"><h2 class="h2">${tr('Mes artistes')}</h2><a class="sub" href="#/illustrateurs">${follows.length > 1 ? F('{0} suivis', follows.length) : F('{0} suivi', follows.length)}</a></div><p class="pad small" style="margin:0 0 8px">${tr('Leurs cartes récentes que tu n’as pas.')}</p><div class="hrow" style="padding-bottom:18px">${cs.map(c => tile(c, { meta: ill(c) })).join('')}</div>`;
}
