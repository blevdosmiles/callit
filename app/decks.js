/* CallIt! · Decks : ceux du moment et les miens. */
'use strict';

/* Decks du moment (data/meta/<jeu>.json : Limitless TCG pour Pokémon et One Piece, TopDeck.gg pour Magic, Yu-Gi-Oh! et Riftbound) */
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
/* ---------- Mes decks : gardés sur l'appareil, sauvegardés avec le compte ---------- */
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
  for (const id in CODES_INT) m.set(CODES_INT[id], id);
  for (const d of (META && META.decks) || []) for (const [, , code, , key] of d.list || []) if (code && key) { const sid = key.split(':')[1]; if (!m.has(code.toUpperCase())) m.set(code.toUpperCase(), sid); }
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
  const rows = (d.list || []).map(x => { const own = x[4] ? Math.min(x[0], ownedByName(x[4])) : 0; const need = x[0] - own; const c = x[4] && BYKEY.get(x[4]); const p = c && price(c); total += x[0]; have += own; miss += need; if (need) { if (p) cost += need * prixAff(p); else noPrice += need; } return { x, own, need, c, p }; });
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
    const inner = `<span class="mid"><b>${n} × ${esc(c ? cardName(c) : name)}</b><span>${c ? '' : esc(`${set || ''} ${num || ''}`.trim()) + ' · '}${need ? `<i class="st-i loss">${F('il en manque {0}', need)}</i>` : `<i class="st-i gain">${F('complet')}</i>`}${own ? ' · ' + F('tu en as {0}', own) : ''}${!c ? ' · ' + F('carte non reconnue') : ''}</span></span><span class="px"><b class="num">${need && p ? prixEn(need * prixAff(p)) : need ? '—' : ''}</b><span>${p ? F('{0} pièce', eur(p)) : F('pas de cote')}</span></span>`;
    return c ? `<a class="line" href="#/carte/${encodeURIComponent(key)}"><span class="thumb">${cimg(c)}</span>${inner}</a>` : `<div class="line"><span class="thumb"></span>${inner}</div>`; };
  const editing = deckEditId === d.id;
  return `<div class="top">${backBtn()}<h1 class="title">${esc(d.name)}</h1></div>
  <div class="pad"><p class="sub" style="margin:0">${F('{0} cartes · tu en as {1}', k.total, k.have)}</p>
  <div class="num" style="font-weight:700;font-size:var(--t-prix);margin-top:12px">${k.miss ? prixEn(k.cost) : '✓'}</div><div class="small">${k.miss ? F(k.miss > 1 ? 'pour les {0} cartes qui te manquent' : 'pour la carte qui te manque', k.miss) + (k.noPrice ? ' · ' + F('{0} sans cote, non comptées', k.noPrice) : '') : F('Tu as toutes les cartes de ce deck.')}</div>
  ${PKM && k.total !== 60 && k.total ? `<p class="small" style="margin-top:8px">${F('Attention : la liste compte {0} cartes au lieu de 60.', k.total)}</p>` : ''}
  ${k.miss ? `<button class="btn primary full" style="margin-top:12px" data-act="mydeckwish" data-id="${esc(d.id)}">${icon('heart', 18)} ${F('Mettre les manquantes dans mes envies')}</button>` : ''}<div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn small" data-act="mydeckedit" data-id="${esc(d.id)}">${F('Modifier la liste')}</button><button class="btn small" data-act="mydeckcopy" data-id="${esc(d.id)}">${F('Copier la liste')}</button><button class="btn small" data-act="mydeckdel" data-id="${esc(d.id)}">${F('Supprimer')}</button></div></div>
  ${editing ? `<form class="pad stack" data-form="editdeck" data-id="${esc(d.id)}" style="gap:10px;margin-top:8px"><label class="stack" style="gap:6px"><b>${F('Nom du deck')}</b><input class="fld" name="name" maxlength="60" required value="${esc(d.name)}"></label><label class="stack" style="gap:6px"><b>${F('Liste')}</b><textarea class="fld" name="list" rows="14" data-noi18n>${esc(deckText(d))}</textarea></label><div class="btns"><button class="btn" type="button" data-act="mydeckedit" data-id="">${F('Annuler')}</button><button class="btn primary" type="submit">${F('Enregistrer')}</button></div></form>` : ''}
  ${(d.list || []).length ? parts.map(([t, l]) => { const xs = k.rows.filter(r => r.x[5] === t); return xs.length ? `<div class="sect"><h2 class="h2" style="font-family:var(--sans)">${l} (${xs.reduce((a, r) => a + r.x[0], 0)})</h2></div><div class="list">${xs.map(row).join('')}</div>` : ''; }).join('') : `<p class="pad small">${F('Ce deck est vide. Touche « Modifier la liste » pour coller ta liste.')}</p>`}
  <p class="pad small" style="margin-top:12px">${F('« Tu en as » compte toutes les versions de la carte dans ta collection.')}</p>${tabs('')}`;
}
let deckEditId = '';
function myDecksBlock(sansTitre) {
  const items = gameDecks().map(d => { const k = deckNeeds(d); const c = deckCard(d); return `<a class="line" href="#/mondeck/${encodeURIComponent(d.id)}"><span class="thumb">${c ? cimg(c) : ''}</span><span class="mid"><b>${esc(d.name)}</b><span>${k.total ? (k.miss ? F('il te manque {0} cartes', k.miss) : F('complet')) : F('liste vide')}</span></span><span class="px"><b class="num">${k.miss ? prixEn(k.cost) : ''}</b><span>${k.miss ? F('à acheter') : ''}</span></span></a>`; }).join('');
  return `<div class="sect between">${sansTitre ? '<span></span>' : `<h2 class="h2" style="font-family:var(--sans)">${F('Mes decks')}</h2>`}<a class="sub" href="#/mondeck/nouveau">${F('+ Nouveau deck')}</a></div>
  ${items ? `<div class="list">${items}</div>` : `<div class="pad"><div class="panel small">${F('Colle une liste ou copie un deck du moment : CallIt! te dit ce qui te manque et combien ça coûte.')}</div></div>`}`;
}
function copyMetaDeck(id) {
  const d = META && META.decks.find(x => x.id === id); if (!d) return;
  const nd = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: d.name, list: (d.list || []).map(x => x.slice(0, 6)), created: new Date().toISOString().slice(0, 10), from: d.id, game: GAME };
  myDecks.unshift(nd); saveDecks(); toast(F('Deck copié dans « Mes decks »')); location.hash = '#/mondeck/' + nd.id;
}
// Grille ou liste dans la recherche (11/12/2026), au choix de chacun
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
  <p class="pad small" style="margin:0 0 10px">${F(META.online !== false ? 'Format {0} · {1} tournois en ligne, {2} joueurs, du {3} au {4}.' : 'Format {0} · {1} tournois, {2} joueurs, du {3} au {4}.', esc(tr(META.format === 'STANDARD' ? 'Standard' : META.format || 'Standard')), META.tournaments, (META.players || 0).toLocaleString(LOCALE), fdate(META.from), fdate(META.to))}</p>
  <div class="pad" style="padding-top:0;padding-bottom:10px"><label for="deckq" class="sr">${F('Chercher un deck ou une carte')}</label><input id="deckq" class="search" type="search" autocomplete="off" placeholder="${F('Chercher un deck ou une carte')}"></div>
  <div class="list" id="metadecks">${decks.map((d, i) => { const c = deckCard(d), k = deckCost(d); return `<a class="line" data-hay="${esc(hay(d))}" href="#/deck/${encodeURIComponent(d.id)}"><span class="thumb">${c ? cimg(c) : ''}</span><span class="mid"><b>${i + 1}. ${esc(d.name)}</b><span>${(Math.round(d.share * 1000) / 10).toLocaleString(LOCALE)} % des joueurs · ${d.top8} top 8</span></span><span class="px"><b class="num">${k.t ? eur(k.t) : '—'}</b><span>le deck${k.miss ? ' (≈)' : ''}</span></span></a>`; }).join('')}</div>
  <p class="pad small" id="deckq-none" style="display:none">${F('Aucun deck du moment ne correspond.')}</p>
  <p class="pad small" style="margin-top:10px">${F(PKM ? 'Prix : les 60 cartes de la meilleure liste, à la cote {0} du jour.' : 'Prix : toutes les cartes de la meilleure liste, à la cote {0} du jour.', esc(SRC()))} ${metaCredit()}.</p>`;
  }
  return body;
}
// Mes decks, dans Ma collection
function viewDecks() { return `<div class="top"><h1 class="title">${F('Ma collection')}</h1></div>${colHaut()}${colTabs('decks')}${colLigne(myDecks.map(d => [d.game || 'pkm', 1]))}${myDecksBlock(true)}${decksDuMoment()}${tabs('collection')}`; }
function viewDeck(id) {
  if (!META) { loadMeta(); return `<div class="top">${backBtn()}</div><div class="pad small">Chargement…</div>${tabs('')}`; }
  const d = (META.decks || []).find(x => x.id === id);
  if (!d) return `<div class="top">${backBtn()}</div>${impasse('Deck introuvable.')}${tabs('')}`;
  const k = deckCost(d), parts = deckParts();
  const row = ([n, name, set, num, key]) => { const c = key && BYKEY.get(key); const p = c && price(c); const own = c && collection.filter(it => it.key === key).reduce((a, it) => a + (it.qty || 1), 0);
    // Sous le nom : ce qu'on en a. Le code de la série et le numéro (« bw9 111 ») ne se lisent que sur une carte non reconnue, la seule qu'on ne peut pas ouvrir (Jérémie, 29/12/2026)
    const sous = [c ? '' : esc(`${set || ''} ${num || ''}`.trim()), own ? F('tu en as {0}', own) : ''].filter(Boolean).join(' · ');
    const inner = `<span class="mid"><b>${n} × ${esc(c ? cardName(c) : name)}</b>${sous ? `<span>${sous}</span>` : ''}</span><span class="px"><b class="num">${p ? eur(n * p) : '—'}</b><span>${p ? eur(p) + ' pièce' : 'pas de cote'}</span></span>`;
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
