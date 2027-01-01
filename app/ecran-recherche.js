/* CallIt! · Écran Recherche : idées, résultats, sets par année. */
'use strict';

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
// Le bouton « Langue » montre les langues choisies pour les cartes, en drapeaux jusqu'à trois ; les scellés montrent les mêmes (01/01/2027)
const drapeauxChoisis = () => { const ex = excluded(), l = LANGS.filter(([c]) => !ex.has(c)); return S.excluded.length && l.length <= 3 && l.every(([c]) => langFlag(c)) ? l.map(([c]) => langFlag(c)).join('') : ''; };
const languesVues = () => (d => d ? `<span class="fls">${d}</span>` : `<span>${esc(tr('Langue'))}</span>`)(drapeauxChoisis());
let shown = 60, showHidden = false, lastQueryKey = '';
function viewSearch(params) {
  const qkey = params.toString();
  if (qkey !== lastQueryKey) { shown = 60; showHidden = false; lastQueryKey = qkey; }
  const camOk = PKM || CAM_G_SRC[GAME];
  const cam = camOk ? params.get('cameo') || '' : '';
  if (!PKM && camOk && !camG()) loadCameosG(GAME).then(() => { const f = () => { if (location.hash.startsWith('#/recherche')) render(true); }; window.CallItOnglets ? CallItOnglets.apres(f) : f(); });
  const ES = window.CallItSet && CallItSet.enSet(params) ? CallItSet : null; // les cartes d'un set : leur tri et leurs raretés (cartes-set.js)
  const res0 = searchCards(params);
  // Rien trouvé : on corrige la faute (« dracofeu » → Dracaufeu) et on montre directement ces résultats
  const fx = res0 && !res0.length && !cam ? fuzzySearch(params, res0) : null, res = ES && res0 ? ES.ranger(fx ? fx.res : res0, params) : fx ? fx.res : res0;
  // Un Pokémon cherché par son nom : onglets « Psykokwak » / « Caméos » (cartes où il apparaît sans en être le sujet)
  const spDex = cam || (PKM ? querySpecies(params, res) : camOk ? querySubject(params) : '');
  if (PKM && spDex && !CAMEOS) loadCameos().then(() => { if (location.hash.startsWith('#/recherche')) render(true); });
  const camN = spDex ? (PKM ? cameoCount(spDex) : camG() ? camGCount(spDex) : 0) : 0;
  if (window.CallItTendances) CallItTendances.cherche(cam || !res ? '' : fx ? fx.q : params.get('q'), res && res[0]);
  const camLabel = id => PKM ? speciesName(id) : camGName(id);
  const camSrc = PKM ? ['RotomAmiti', (CAMEOS && CAMEOS.url) || 'https://docs.google.com/spreadsheets/d/18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY/htmlview'] : CAM_G_SRC[GAME] || ['', ''];
  const camQ = v => { const u = new URLSearchParams(params); v ? u.set('cameo', v) : u.delete('cameo'); return '#/recherche?' + u; };
  // Caméos : une pastille de plus dans la ligne des filtres (plus d'onglets à part, 11/12/2026)
  const camChip = spDex && (camN || cam) ? `<a class="chip ${cam ? 'on' : ''}" href="${camQ(cam ? '' : spDex)}" aria-pressed="${!!cam}">${(t => bi(cam, t, t + ' ✕'))(esc(tr('Caméos')) + (camN ? ' · ' + camN.toLocaleString(LOCALE) : ''))}</a>` : '';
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
    const ca = window.CallItTendances ? CallItTendances.html() : '', ideas = ca ? [] : ideesRecherche();
    // Exemples en images (11/12/2026) : la carte la plus en vue de chaque recherche, avec son nom dessous
    body = (ca || `<div class="pad stack" style="margin-top:18px"><div class="small eyebrow">Essaie par exemple</div><div class="ex-row">${ideas.map(i => { const c = exampleCard(i); return `<a class="ex-tile" href="#/recherche?q=${encodeURIComponent(i)}">${c ? `<span class="ex-img">${cimg(c)}</span>` : ''}<span class="ex-n">${esc(i).replace(/\.(?=[^.\s]{4})/g, '.<wbr>')}</span></a>`; }).join('')}</div></div>`)
    + setBrowser(params);
  } else {
    const vis = [], hid = [];
    const qn = norm((fx ? fx.q : params.get('q') || '').trim()), named = c => qn && c.langs.length === 1 && (norm(cardName(c)) === qn || norm(c.n.en || '') === qn || norm(NAME_ALIAS[c.n.en] || '') === qn);
    for (const c of res) (isHidden(c) && !named(c) ? hid : vis).push(c);
    if (!ES && S.sort === 'pert' && IMGS) { const rg = new Map(vis.map(c => [c, (isHidden(c) ? 2 : 0) + (hasImg(c) ? 0 : 1)])); vis.sort((a, b) => rg.get(a) - rg.get(b)); } // cartes avec image d'abord, celles d'une langue masquée à la fin
    const all = showHidden ? res : vis;
    const page = all.slice(0, shown);
    window.CallItListe = { page: location.hash, cles: () => all.map(c => c.key) }; // d'une carte à la suivante (carte-suivante.js)
    const hidLangs = [...new Set(hid.flatMap(c => c.langs))];
    // Un seul mot cherché et aucune carte dont un mot du nom commence par lui (« luffy » ne trouvait que Jumpluff, Baie Molletonnée…) :
    // c'est sans doute une carte d'un autre jeu
    const qm = norm((params.get('q') || '').trim()), noms = all.slice(0, 60).flatMap(c => Object.values(c.n || {})).filter(v => typeof v === 'string').map(norm);
    // le mot n'apparaît qu'au milieu d'un autre mot (« fluffy »), jamais au début d'un mot d'un nom
    const ailleurs = !fx && all.length && qm.length >= 4 && /^[a-z]+$/.test(qm) && !params.get('set') && noms.some(v => v.includes(qm)) && !noms.some(v => v.split(/[^a-z0-9]+/).some(w => w.startsWith(qm)));
    const camLien = spDex && camN && !cam ? `<a class="st-lien" href="${camQ(spDex)}"><span>${esc(F(camN > 1 ? '{0} caméos' : '{0} caméo', camN.toLocaleString(LOCALE)))}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : '';
    // Le même texte dans les scellés : sous les sets trouvés, ou tout en haut quand aucune carte n'a tous ces mots (« gem pack display »)
    const compte = PKM && spDex && !cam && window.CallItCompteur ? CallItCompteur.lienRecherche(spDex) : '', liens = compte + camLien;
    const enScelle = PKM && !ES && !cam && !params.get('ill') && !params.get('dex') && window.CallItSet ? CallItSet.versScelles(params.get('q'), liens) : liens ? `<div class="pad st-autre">${liens}</div>` : '', enTete = fx || !all.length && !hid.length;
    body = (enTete ? enScelle : '') + (fx ? fixNote(params.get('q'), fx) : '') + (ailleurs ? `<div class="pad" style="padding-top:14px"><div class="fixnote stack" role="status"><span>${F('Aucune carte {0} ne s’appelle « {1} ».', esc(GI.name), esc((params.get('q') || '').trim()))}</span>${autresJeuxRow(params.get('q'))}</div></div>` : '') + (ES ? ES.haut(params) : window.CallItSet && !cam && !params.get('ill') && !params.get('dex') ? CallItSet.trouves(fx ? fx.q : params.get('q'), res) : '') + (enTete ? '' : enScelle) + (all.length || hid.length ? `<div class="sect between res-tete" style="padding-top:16px"><b>${ES ? F(all.length > 1 ? '{0} cartes' : '{0} carte', all.length.toLocaleString(LOCALE)) : `${all.length.toLocaleString(LOCALE)} résultat${all.length > 1 ? 's' : ''}`}</b><div class="row" style="gap:8px;align-items:center"><label class="sub"><span class="tri-mot">tri : </span>${ES ? ES.choix() : `<select data-act="sort" style="border:0;background:transparent;font-weight:600">${Object.entries(sortL).map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</label>${vueSw()}</div></div>` : '') + `
    ${page.some(isHidden) ? `<div class="pad srch-voile"><button class="linkbtn small" data-act="voile">${F('Pourquoi des cartes sont grisées ?')}</button></div>` : ''}
    ${S.vue !== 'liste' ? `<div class="grid">${page.map(c => tile(c, { badge: isHidden(c) ? c.langs[0] : '', voile: isHidden(c), from: true, ...(ES ? { ligne: ES.ligne(c), cote: ES.prix(c) } : {}) })).join('')}</div>` : `<div class="list results">${page.map(c => lineRow(c, isHidden(c), ES && ES.sous(c))).join('')}</div>`}
    ${all.length > shown ? `<div class="pad" style="margin-top:14px"><button class="btn full" data-act="more">${voirPlus(all.length - shown, all.length)}</button></div>` : ''}
    ${hid.length && (all.length <= shown || !all.length) ? `<div class="pad srch-hid"><span>${esc(showHidden ? F('Les {0} résultats en {1} sont affichés pour cette recherche.', hid.length, andList(langNames(hidLangs))) : F(hid.length > 1 ? '{0} résultats masqués ({1}).' : '{0} résultat masqué ({1}).', hid.length, andList(langNames(hidLangs))))}</span><button class="linkbtn small" data-act="showhidden">${bi(showHidden, 'Voir', 'Masquer')}</button></div>` : ''}
    ${!all.length && !hid.length ? noResult(params.get('q')) : ''}`;
  }
  // Le set ou l'illustrateur choisi en premier, les caméos avant l'état : visibles au téléphone sans faire défiler la ligne
  const filtres = filt.map(([l, k]) => `<button class="chip on" data-act="unfilter" data-k="${k}" aria-label="${esc(F('Retirer le filtre {0}', tr(l)))}">${esc(l)} ✕</button>`).join('');
  // « Cartes / Scellés » : au bout de la ligne des filtres, toujours à la même place (24/12/2026). Au-dessus de la recherche,
  // cette ligne n'existait que pour Pokémon et tout descendait en changeant de jeu.
  const typeTabs = !PKM ? '' : `<div class="face" role="tablist" aria-label="Type">${[['', 'Cartes'], ['scelles', 'Scellés']].map(([k, l]) => { const q = new URLSearchParams(params); k ? q.set('t', k) : q.delete('t'); q.delete('cat'); q.delete('r'); q.delete('zone'); if (k && ES && SEALED && !SEALED.vente.some(x => sealSet(x) === DB.sets[+q.get('set')])) q.delete('set'); return `<a role="tab" aria-selected="${(params.get('t') || '') === k}" class="${(params.get('t') || '') === k ? 'on' : ''}" href="#/recherche?${q}">${l}</a>`; }).join('')}</div>`;
  if (PKM && !scellesPrets()) setTimeout(() => whenIdle(() => { if (PKM && location.hash.startsWith('#/recherche')) { Promise.all([loadSealed(), loadBoites()]).then(() => { if (window.CallItScellesHaut) CallItScellesHaut.avance(); }).catch(() => {}); loadCameos(); } }), 800); // « Scellés » et les caméos d'un Pokémon cherché sont alors là tout de suite
  if (params.get('t') === 'scelles') return `${hautRecherche()}
  <form class="pad srch-form srch-sc" style="padding-top:12px" data-act="search"><label for="q" class="sr">Chercher un produit scellé</label><input id="q" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Display, ETB, coffret, nom du set…" value="${esc(params.get('q') || '')}"></form>
  ${sealedResults(params, typeTabs)}${tabs('recherche')}`;
  return `${hautRecherche()}
  <form class="pad srch-form" style="padding-top:12px" data-act="search"><label for="q" class="sr">Chercher une carte</label><input id="q" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Nom, set, numéro, illustrateur…" value="${esc(params.get('q') || '')}">${spDex && !cam && window.CallItCompteur ? CallItCompteur.etoile(spDex) : ''}${PKM ? scanBtn('srch-cam', '') : ''}</form>
  <div class="pad srch-ligne"><div class="chips${cam || filt.length ? ' scroll' : ''} srch-filt">${filtres}<a class="btn small ce-menu" href="#/langues" aria-label="${esc(F('Langues : {0}', tr(langLabel)))}">${languesVues()}${chevBas}</a>${cam ? camChip : ''}<button class="btn small ce-menu${S.minCond === 'EX' ? '' : ' mis'}" data-act="cond" aria-label="${esc(tr('État') + ' : ' + tr(condLabel))}"><span>${S.minCond === 'EX' ? esc(tr('État')) : etatH(S.minCond, true)}</span>${chevBas}</button></div>${typeTabs}</div>
  ${camNote}
  ${scanPanel()}
  ${params.get('set') && DB.sets[+params.get('set')] && !ES ? colExtra('setLink', +params.get('set')) + setIndexPanel(+params.get('set')) : ''}
  ${scanState && !scanState.reste && !params.get('q') && !params.get('set') ? '' : body}${ES ? setIndexPanel(+params.get('set')) : ''}${tabs('recherche')}`;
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
  const ideas = PKM ? [0, 1, 3, 5].map(i => ideesRecherche()[i]) : [], ex = PKM ? null : BYKEY.get(CARTE_EX[GAME]); // les noms dans la langue de l'appli (24/12/2026) ; le numéro d'exemple, celui du jeu ouvert
  return `<div class="pad" style="padding-top:14px"><div class="fixnote stack" role="status">${oupsBloc((q || '').trim() ? F('Aucune carte pour « {0} ».', esc(q.trim())) : F('Aucune carte trouvée.'), `<span class="sub">${ex ? F('Essaie le nom, le nom anglais ou le numéro de la carte ({0}).', esc(numLabel(ex))) : F('Essaie le nom, le nom anglais ou le numéro en bas de la carte (65/82).')}</span>`)}
  <div class="row" style="gap:8px;flex-wrap:wrap">${PKM ? `<label class="btn small primary" for="scanfile" role="button">${icon('camera', 16)} ${F('Scanner la carte')}</label>` : ''}<a class="btn small" href="#/recherche">${F('Parcourir les sets')}</a></div>${autresJeuxRow(q)}
  ${ideas.length ? `<div class="chips">${ideas.map(i => `<a class="chip" href="#/recherche?q=${encodeURIComponent(i)}">${esc(i)}</a>`).join('')}</div>` : ''}</div></div>`;
}

/* ---------- Parcourir les cartes par années puis collections (recherche vide) ---------- */
// Logo d'une collection Pokémon : dans la langue de l'appli, sinon en anglais, sinon chez pokemontcg.io (SEAL_LOGO_ALT).
// Ces petites séries (kits du dresseur, McDonald's, galeries, énergies…) n'ont de logo nulle part : on ne le demande pas (vérifié le
// 25/12/2026). Demandé pour rien, il gardait sa place au-dessus du nom, puis toute la liste remontait. me06 : à retirer d'ici quand son logo arrivera
const SANS_LOGO = /^(tk-|20\d\d[a-z]|miscp$|bog$|ex5\.5$|exu$|xya$|sma$|sve$|mee$|mep$|me06$|mfb$|cel25cc$|swsh4\.5sv$|30th-c$)|(tg|gg)$/;
function setLogoImg(st) {
  if (!PKM || st.reg !== 'en' || !st.serie || SANS_LOGO.test(st.id)) return '';
  // swsh3 : le logo français a un fond blanc, on prend l'anglais
  const u = l => `https://assets.tcgdex.net/${l}/${encodeURIComponent(st.serie)}/${encodeURIComponent(st.id)}/logo.${/^(30th|basep)$/.test(st.id) ? 'png' : 'webp'}`; // ces deux-là n'existent qu'en png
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
/* Images des années (22/12/2026 : « en pop, pour pas qu'il y ait une impression de lag ») : dans une année, elles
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
  // deja : montrées sans leur petit pop. Une année que « Tout déplier » vient d'ouvrir a les mêmes logos juste dessous, et ces pops ralentissaient le défilement (mesuré le 25/12/2026).
  const pics = (k, xs, deja) => { // promos et petites séries à part : après les vraies extensions
    const aPart = ([st]) => /p$|^fut/.test(st.id), l = [...xs].sort((a, b) => aPart(a) - aPart(b)).map(([st]) => logo(st)).filter(Boolean);
    const im = l.length ? l : xs.filter(([, i]) => hasImg(tops.get(i).ci)).slice(0, 14).map(([, i]) => `<span class="thumb set-chase">${cimg(tops.get(i).ci)}</span>`);
    const marque = (h, n) => { const id = GAME + k + ':' + n, vu = deja || YEAR_VU.has(id) ? ' vu' : ''; // repère de yearPop sur l'image (logo ou carte)
      return (h.includes('class="seal-logo"') ? h.replace('class="seal-logo"', `class="seal-logo${vu}"`) : h.replace('<img ', `<img class="${vu.trim()}" `)).replace('<img ', `<img data-yp="${esc(id)}" `); };
    return !im.length ? '' : `<span class="year-pics${l.length ? '' : ' cartes'}" aria-hidden="true">${im.map(marque).join('')}</span>`; };
  const row = ([st, i]) => { const t = tops.get(i), ix = setIndex(i), cb = window.CallItCourbes ? window.CallItCourbes.set(st, ix) : ''; // courbe du set complet (courbes-sets.js)
    return `<a class="seal-coll" href="#/recherche?set=${i}"><span class="thumb set-chase">${cimg(t.ci)}</span><span class="mid">${logo(st)}<b>${esc(setName(st))}</b><span>${(k => k ? esc(k) + ' · ' : '')(codesSet(st))}${t.p && !cb ? F(t.n > 1 ? '{0} cartes · la plus chère : {1}' : '{0} carte · la plus chère : {1}', t.n, eur(t.p)) : F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n)}</span>${cb ? `<span>${F('Set complet ≈ {0}', eur(ix.full.v))}</span>` : ix && ix.full.n >= 3 ? `<span>${F('Set complet ≈ {0}', eur(ix.full.v))} · ${pct(ix.full.ch)}</span><span>${F('Top 3 cartes')} · ${pct(ix.top.ch)} ${F('sur 30 j')}</span>` : ''}</span>${cb}</a>`; };
  const q = v => { const u = new URLSearchParams(params); v ? u.set('zone', v) : u.delete('zone'); return '#/recherche?' + u; };
  // « International / Asie » à droite du titre : sur leur propre ligne, elles faisaient descendre la liste pour Pokémon seulement
  return `<div class="sect between set-tete"><h2 class="h2">${F('Par collection')}</h2>${nJa ? `<div class="chips"><a class="chip ${!ja ? 'on' : ''}" href="${q('')}">${F('International')}</a><a class="chip ${ja ? 'on' : ''}" href="${q('japon')}">${F('Asie')}</a></div>` : ''}</div>
  <div class="pad row" style="gap:8px;justify-content:flex-end;padding-top:4px"><button class="linkbtn small" data-act="setopenall" data-z="${zk}" data-v="1">${F('Tout déplier')}</button><button class="linkbtn small" data-act="setopenall" data-z="${zk}" data-v="0">${F('Tout replier')}</button></div>
  ${years.map(y => { const k = zk + 'y:' + y, o = SET_OPEN.has(k), xs = Y.get(y);
    return `<button class="seal-year" data-act="setopen" data-k="${esc(k)}" aria-expanded="${o}">${chev(o)}<b>${esc(y)}</b><span class="sub">${F(xs.length > 1 ? '{0} collections' : '{0} collection', xs.length)}</span>${pics(k, xs, o && y !== years[0])}</button>${o ? `<div class="seal-colls">${xs.map(row).join('')}</div>` : ''}`; }).join('')}`;
}

// Exemples de recherche des autres jeux : les noms des cartes les plus cotées du jeu ouvert (les exemples Pokémon
// donnaient « Aucune carte » dans Magic, One Piece…). Un seul passage sur la base, gardé tant qu'on ne change pas de jeu.
let ideesMemo = { jeu: '', n: 0, l: [] };
function ideesJeu() {
  if (ideesMemo.jeu === GAME && ideesMemo.n === CARDS.length) return ideesMemo.l;
  const meilleur = new Map(), carte = new Map();
  for (const c of CARDS) { const v = price(c); if (!(v > 0)) continue; const n = cardName(c); if (!n || n.length > 28) continue; if (!(meilleur.get(n) >= v)) { meilleur.set(n, v); if (hasImg(c) && !isHidden(c)) carte.set(n, c); } }
  const l = [...meilleur].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  for (const n of l) if (carte.has(n) && !EX_CACHE.has(n)) EX_CACHE.set(n, carte.get(n)); // son image, sans refaire une recherche par nom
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
