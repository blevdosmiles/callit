/* CallIt! · Compléments de la collection :
   1. Ajouter un set entier : on coche ses cartes rareté par rareté (« master set »), puis on décoche celles qu'on n'a pas.
   2. Ajout rapide : après un scan sûr, un seul geste crée l'exemplaire, avec les réglages habituels.
   3. Courbe de valeur : la valeur de la collection jour après jour, refaite à partir des relevés quotidiens
      (historique/NN.json), chaque carte comptée à partir de sa date d'achat. Rien n'est stocké en plus dans le compte :
      la courbe se recalcule sur chaque appareil à partir de la collection synchronisée et des relevés publics.
   4. Cartes à revendre : une case et un prix visé sur chaque exemplaire, une page qui les réunit (payé, estimation du jour,
      ce qu'il reste après les frais de vente) et une alerte dans l'appli quand l'estimation atteint le prix visé.
   5. Photographier ma carte : la photo de mon exemplaire à la place de l'image officielle, gardée sur l'appareil.
   Fichier séparé de app.js : chargé juste après lui, il réutilise ses fonctions et lui fournit des morceaux de page
   par window.CallItCollection. Sans ce fichier, l'appli marche comme avant : ces morceaux ne s'affichent pas. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const PLUS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const CAM = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const TAG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.6" cy="8.6" r="1.2"/></svg>';
  const CHEV = o => `<svg class="seal-chev${o ? ' on' : ''}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;

  /* ---------- Créer un exemplaire sans formulaire ---------- */
  let seq = 0;
  // Identifiant unique même quand on crée 300 exemplaires dans la même milliseconde
  const newId = () => Date.now().toString(36) + (seq++ % 46656).toString(36).padStart(3, '0') + Math.random().toString(36).slice(2, 4);
  const blank = (key, lang, cond, date) => ({ id: newId(), key, lang, cond, rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: date || '', note: '' });
  const langName = l => (LANG[l] ? LANG[l].name : l);
  const condName = k => (CONDS.find(x => x[0] === k) || ['', k])[1];
  const nCards = n => (n > 1 ? n + ' cartes' : n + ' carte');
  const ownKeys = () => new Set(collection.map(it => it.key));
  // Cartes vendues avec le set mais hors de sa liste officielle (Mew R, G et B du 30ᵉ anniversaire) : à part, et hors des totaux
  const HORS = new Set(['RGB Rare']);
  const horsSet = c => HORS.has(rar(c));
  const horsCount = new Map();
  const horsN = si => { const k = GAME + ':' + si; if (!horsCount.has(k)) horsCount.set(k, PKM ? CARDS.filter(c => c.s === si && !c.x && horsSet(c)).length : 0); return horsCount.get(k); };
  // Le set des promos de la même époque (MEP pour Méga-Évolution, SVP pour Écarlate et Violet…)
  function promoSet(st) {
    if (!PKM || !st || st.reg !== 'en' || !st.serie || /p$/i.test(st.id)) return -1;
    return DB.sets.findIndex(x => x.reg === 'en' && x.serie === st.serie && x.id !== st.id && /p$/i.test(x.id) && !x.x);
  }
  // Réglages habituels : la langue et l'état qui reviennent le plus dans ma collection (langs : les langues possibles ici)
  function usual(langs) {
    const top = (val, ok) => {
      const m = new Map(); let best = '', n = 0;
      for (const it of collection) { if (!BYKEY.has(it.key)) continue; const v = val(it); if (!v || !ok(v)) continue; const x = (m.get(v) || 0) + (it.qty || 1); m.set(v, x); if (x > n) { best = v; n = x; } }
      return best;
    };
    return { lang: top(it => it.lang, v => !langs || langs.includes(v)), cond: top(it => (it.grader ? '' : it.cond), v => COND_RANK[v] != null) || 'NM' };
  }

  /* ---------- 1. Ajouter un set ---------- */
  const SET = { si: -1, sel: new Set(), rev: new Set(), open: new Set(), lang: '', cond: 'NM', last: null, q: '', zone: '', all: false };
  let setIdx = null, MODEL = null;
  // Changement de jeu sans recharger la page : le set ouvert et les listes calculées appartenaient à l'ancien jeu
  window.addEventListener('callit:jeu', () => {
    setIdx = null; MODEL = null; Object.assign(SET, { si: -1, last: null, q: '', zone: '', all: false }); SET.sel.clear(); SET.rev.clear(); SET.open.clear();
    CARD_R = GAME === 'ygo' ? 86 / 59 : 88 / 63;
  });
  // Les sets qui ont des cartes dans la base, du plus récent au plus ancien
  function setList() {
    if (setIdx && setIdx.n === CARDS.length) return setIdx.list;
    const seen = new Set(); for (const c of CARDS) if (!c.x) seen.add(c.s);
    const list = [...seen].filter(si => DB.sets[si] && !DB.sets[si].x).sort((a, b) => (DB.sets[b].date || '').localeCompare(DB.sets[a].date || ''));
    setIdx = { n: CARDS.length, list }; return list;
  }
  function haveBySet() {
    const m = new Map();
    for (const it of collection) { const c = BYKEY.get(it.key); if (!c || c.x) continue; if (!m.has(c.s)) m.set(c.s, new Set()); m.get(c.s).add(c.num); }
    return m;
  }
  function setsBody() {
    const have = haveBySet(), all = setList(), q = norm(SET.q.trim());
    const row = si => {
      const st = DB.sets[si], h = have.has(si) ? have.get(si).size : 0, tot = setSize(si) - horsN(si);
      return `<a class="line" href="#/set/${si}"><span class="mid"><b>${esc(setName(st))}</b><span>${esc(year(st))}</span></span><span class="px">${h ? `<b class="num">${h} sur ${tot}</b>` : `<span>${nCards(tot)}</span>`}</span></a>`;
    };
    if (q) {
      const xs = all.filter(si => { const st = DB.sets[si]; return norm(Object.values(st.name).join(' | ') + ' | ' + st.id).includes(q); }).slice(0, 60);
      return xs.length ? `<div class="list" style="margin-top:14px">${xs.map(row).join('')}</div>` : `<div class="pad" style="margin-top:14px"><div class="note">Aucun set trouvé. Essaie un autre nom.</div></div>`;
    }
    const zone = all.filter(si => (DB.sets[si].reg === 'ja') === (SET.zone === 'ja'));
    const mine = zone.filter(si => have.has(si)).sort((a, b) => have.get(b).size / setSize(b) - have.get(a).size / setSize(a));
    const shown = SET.all ? zone : zone.slice(0, 12);
    return `${mine.length ? `<div class="sect"><h2 class="h2">Mes sets en cours</h2></div><div class="list">${mine.map(row).join('')}</div>` : ''}
    <div class="sect"><h2 class="h2">${SET.all ? 'Tous les sets' : 'Sets récents'}</h2></div><div class="list">${shown.map(row).join('')}</div>
    ${zone.length > shown.length ? `<div class="pad" style="margin-top:14px"><button class="btn" data-col="allsets">Voir tous les sets (${zone.length})</button></div>` : ''}`;
  }
  function viewSets() {
    const hasJa = PKM && setList().some(si => DB.sets[si].reg === 'ja');
    return `<div class="top">${backBtn()}<h1 class="title">Ajouter un set</h1></div>
    <div class="pad" style="padding-top:12px"><label for="colq" class="sr">Chercher un set</label><input id="colq" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Nom du set…" value="${esc(SET.q)}"></div>
    ${hasJa ? `<div class="pad chips" style="padding-top:10px"><button class="chip ${SET.zone ? '' : 'on'}" data-col="zone" data-v="">International</button><button class="chip ${SET.zone ? 'on' : ''}" data-col="zone" data-v="ja">Asie</button></div>` : ''}
    <div id="col-sets">${setsBody()}</div>${tabs('collection')}`;
  }

  // Les cartes d'un set, rangées par rareté : communes, peu communes et rares d'abord, puis les autres dans l'ordre des numéros
  function model(si) {
    if (MODEL && MODEL.si === si && MODEL.n === CARDS.length) return MODEL;
    const st = DB.sets[si]; if (!st || st.x) return null;
    const cards = CARDS.filter(c => c.s === si && !c.x).sort(cmpNum); if (!cards.length) return null;
    const by = new Map();
    cards.forEach((c, i) => { const r = rar(c) || '', k = horsSet(c) ? '#hors' : r === 'None' ? '' : r; if (!by.has(k)) by.set(k, { k, cards: [], pos: 0 }); const g = by.get(k); g.cards.push(c); g.pos += i; });
    const FIRST = { Common: 0, Uncommon: 1, Rare: 2, 'Rare Holo': 3, 'Holo Rare': 3 };
    const rank = g => (g.k === '#hors' ? 2e9 : g.k === '' ? 1e9 : g.k in FIRST ? FIRST[g.k] : 10 + g.pos / g.cards.length);
    const groups = [...by.values()].sort((a, b) => rank(a) - rank(b));
    let langs = LANGS.map(l => l[0]).filter(l => cards.some(c => c.langs.includes(l)));
    if (!langs.length) langs = [...new Set(cards.flatMap(c => c.langs))];
    if (!langs.length) langs = [st.reg === 'en' ? 'en' : 'ja'];
    return (MODEL = { si, n: CARDS.length, st, cards, groups, langs });
  }
  const rarName = k => (k === '#hors' ? 'Hors set officiel' : k === '' ? 'Autres' : k in RAR_FR ? RAR_FR[k] || 'Autres' : k);
  const isOpen = (m, g) => m.groups.length === 1 || SET.open.has(g.k);
  function groupHead(m, g, gi, own) {
    const n = g.cards.length, nOwn = g.cards.filter(c => own.has(c.key)).length, free = n - nOwn, nSel = g.cards.filter(c => SET.sel.has(c.key) && !own.has(c.key)).length, open = isOpen(m, g);
    const bits = [`<span>${nCards(n)}</span>`, nOwn === n ? '<span>tu les as toutes</span>' : nOwn ? `<span>tu en as ${nOwn}</span>` : '', nSel ? `<span>${nSel > 1 ? nSel + ' cochées' : nSel + ' cochée'}</span>` : ''].filter(Boolean).join(' · ');
    // 29/12/2026 (Jérémie : « sur commune, je mettrais le rond, peu commune le losange ») : le symbole de la carte à la place du mot, quand il est sûr
    const sym = g.k && g.k !== '#hors' && g.cards[0] ? rarSymbole(g.cards[0]) : '', nom = rarName(g.k);
    const name = `<span class="ms-gn"><b${sym ? ' class="ms-rs"' : ''}>${sym ? `<span class="rs-s" role="img" title="${esc(tr(nom))}" aria-label="${esc(tr(nom))}">${sym}</span>` : esc(nom)}</b><span class="sub">${bits}</span></span>`;
    return `<div class="ms-g" data-g="${gi}">${m.groups.length === 1 ? `<span class="ms-gh">${name}</span>` : `<button class="ms-gh" data-col="open" data-g="${gi}" aria-expanded="${open}">${CHEV(open)}${name}</button>`}${free ? `<button class="linkbtn small ms-tc" data-col="tickall" data-g="${gi}">${bi(nSel >= free, 'Tout cocher', 'Tout décocher')}</button>` : ''}</div>`;
  }
  // Pastille « reverse » : sur chaque carte qui existe en reverse, à toucher pour ajouter ou enlever la reverse seule
  const revPill = (c, o) => (hasRev(c) && !o.has(c.key) ? `<span class="ms-rv${SET.rev.has(c.key) ? ' on' : ''}" role="button" data-col="revtog" data-key="${esc(c.key)}" aria-pressed="${SET.rev.has(c.key)}">+ reverse</span>` : '');
  function cardTile(c, own, o = ownRev()) {
    const mine = own.has(c.key), on = !mine && SET.sel.has(c.key), p = price(c);
    return `<button type="button" class="tile ms-c${on ? ' on' : ''}${mine ? ' own' : ''}" ${mine ? 'aria-disabled="true"' : `data-col="tick" data-key="${esc(c.key)}" aria-pressed="${on}"`}>${cimg(c, { lang: SET.lang })}<span class="ms-ck">${CHECK}</span>${revPill(c, o)}${mine ? '<span class="sr">Déjà dans ma collection</span>' : ''}<span class="nm">${esc(cardName(c))}</span><span class="mt">${esc(c.num)}${p > 0 ? ' · ' + eurC(p) : ''}</span></button>`;
  }
  const picked = (m, own) => m.cards.filter(c => SET.sel.has(c.key) && !own.has(c.key));
  // Master set : chaque carte du set, plus sa version reverse quand elle existe (Pokémon)
  const ownRev = () => new Set(collection.filter(it => it.rev).map(it => it.key));
  const hasRev = c => PKM && !horsSet(c) && !!quoteHolo(c);
  const revPicked = m => { const o = ownRev(); return m.cards.filter(c => SET.rev.has(c.key) && !o.has(c.key)); };
  const masterFull = (m, own) => { const o = ownRev(), main = m.cards.filter(c => !horsSet(c)); return main.every(c => own.has(c.key) || SET.sel.has(c.key)) && main.every(c => !hasRev(c) || o.has(c.key) || SET.rev.has(c.key)); };
  const masterLabel = (m, own) => bi(masterFull(m, own) && (picked(m, own).length || revPicked(m).length), 'Master set', 'Décocher');
  function bar(m, own) {
    const sel = picked(m, own), rv = revPicked(m), n = sel.length + rv.length;
    if (!n && SET.last && SET.last.length) {
      const k = SET.last.length;
      return `<div class="ms-bar" id="ms-bar"><div class="ms-bar-t"><b>${k > 1 ? k + ' cartes ajoutées' : k + ' carte ajoutée'}</b><a class="small" href="#/collection">Voir ma collection</a></div><button class="btn small" data-col="undo">Annuler l’ajout</button></div>`;
    }
    let v = 0; for (const c of sel) { const e = ownValue({ lang: SET.lang, cond: SET.cond, rev: false, grader: '' }, c); if (e) v += e.u; }
    for (const c of rv) { const e = ownValue({ lang: SET.lang, cond: SET.cond, rev: true, grader: '' }, c); if (e) v += e.u; }
    return `<div class="ms-bar" id="ms-bar"><div class="ms-bar-t">${n ? `<span class="ms-bar-l"><b>${n > 1 ? n + ' cochées' : n + ' cochée'}</b><button type="button" class="linkbtn small ms-clear" data-col="clearsel">Tout décocher</button></span><span class="small">${rv.length ? `<span>${rv.length > 1 ? 'dont ' + rv.length + ' reverses' : 'dont 1 reverse'}</span>${v > 0 ? ' · ' : ''}` : ''}${v > 0 ? `<b class="num">${ownMoney(v)}</b>` : ''}</span>` : '<span class="sub">Aucune carte cochée</span>'}</div><button class="btn primary" data-col="addsel" ${n ? '' : 'disabled'}>Ajouter</button></div>`;
  }
  const allLabel = (m, own) => { const free = m.cards.filter(c => !horsSet(c) && !own.has(c.key)), n = free.length; return bi(n && free.every(c => SET.sel.has(c.key)), 'Tout le set', 'Décocher'); };
  function viewSet(si) {
    const m = model(si);
    if (!m) return `<div class="top">${backBtn()}</div>${impasse('Set introuvable.', [['#/collection', 'Voir ma collection']])}${tabs('collection')}`;
    if (SET.si !== si) { // nouveau set : rien de coché, réglages de la dernière fois (sinon les plus habituels)
      const saved = load('colAdd', {}), u = usual(m.langs);
      Object.assign(SET, { si, sel: new Set(), rev: new Set(), open: new Set(), last: null,
        lang: m.langs.includes(saved.lang) ? saved.lang : u.lang || (m.langs.includes(prefLang(m.cards[0])) ? prefLang(m.cards[0]) : m.langs[0]),
        cond: COND_RANK[saved.cond] != null ? saved.cond : u.cond });
    }
    const mineN = setItems(si).reduce((t, it) => t + (it.qty || 1), 0);
    const own = ownKeys(), oRev = ownRev(), main = m.cards.filter(c => !horsSet(c)), nOwn = main.filter(c => own.has(c.key)).length, free = main.length - nOwn, ps = promoSet(m.st);
    const body = m.groups.map((g, gi) => groupHead(m, g, gi, own) + (isOpen(m, g) ? `<div class="grid ms-grid">${g.cards.map(c => cardTile(c, own, oRev)).join('')}</div>` : '')).join('');
    const sub = [`<span>${nCards(main.length)}</span>`, nOwn ? (nOwn === main.length ? '<span>tu les as toutes</span>' : `<span>tu en as ${nOwn}</span>`) : '', esc(year(m.st))].filter(Boolean).join(' · ');
    return `<div class="top">${backBtn()}<h1 class="title">${esc(setName(m.st))}</h1></div>
    <div class="pad"><div class="sub">${sub}</div></div>
    <div class="pad" style="padding-top:12px"><div class="panel stack"><div class="row" style="align-items:flex-end">
      <label class="field" style="flex:1">Langue<select data-col="lang">${m.langs.map(l => `<option value="${esc(l)}" ${l === SET.lang ? 'selected' : ''}>${esc(langName(l))}</option>`).join('')}</select></label>
      <label class="field" style="flex:1">État<select data-col="cond">${CONDS.map(([k, n]) => `<option value="${k}" ${k === SET.cond ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="small">Pour les cartes cochées ici.</div></div></div>
    <div class="pad between ms-tete" style="padding-top:16px;align-items:center"><b style="font-size:var(--t-m)">Coche tes cartes</b><span class="ms-all">${free ? `<button class="btn small" data-col="tickall" data-g="-1">${allLabel(m, own)}</button>` : ''}${m.cards.some(hasRev) ? `<button class="btn small" data-col="master">${masterLabel(m, own)}</button>` : ''}</span></div>
    ${body}
    ${mineN ? `<div class="pad ms-promo"><span class="sub">${mineN > 1 ? 'Tu as ' + mineN + ' cartes de ce set' : 'Tu as 1 carte de ce set'}</span><button type="button" class="btn small" data-col="rmset">Retirer</button></div>` : ''}
    ${ps >= 0 ? `<div class="pad ms-promo"><span class="sub">Les promos de cette époque : <b>${esc(setName(DB.sets[ps]))}</b></span><a class="btn small" href="#/set/${ps}">Voir</a></div>` : ''}
    ${bar(m, own)}${tabs('collection')}`;
  }
  // Après une coche : seuls les compteurs et la barre du bas changent (les images restent en place)
  function refresh() {
    const m = model(SET.si); if (!m) return; const own = ownKeys();
    m.groups.forEach((g, gi) => { const el = app.querySelector(`.ms-g[data-g="${gi}"]`); if (el) el.outerHTML = groupHead(m, g, gi, own); });
    const b = document.getElementById('ms-bar'); if (b) b.outerHTML = bar(m, own);
    const all = app.querySelector('[data-col="tickall"][data-g="-1"]'); if (all) all.innerHTML = allLabel(m, own);
    const ms = app.querySelector('[data-col="master"]'); if (ms) ms.innerHTML = masterLabel(m, own);
  }
  function draw() {
    const p = parseHash().parts;
    if (p[0] === 'vendues') { app.innerHTML = viewSold(); document.title = tr('Vendre') + ' · CallIt!'; return; }
    if (p[0] === 'revente') {
      app.innerHTML = viewSell(); document.title = tr('Vendre') + ' · CallIt!';
      const t = document.querySelector('.alp a[href="#/revente"]'); if (t) t.closest('.alp').remove(); // on y est : le message d'alerte n'a plus lieu d'être
      return;
    }
    const si = p[1] != null && /^\d+$/.test(p[1]) ? +p[1] : null, m = si != null ? model(si) : null;
    app.innerHTML = si == null ? viewSets() : viewSet(si);
    document.title = (m ? setName(m.st) : tr('Ajouter un set')) + ' · CallIt!';
  }
  // Refait la page en gardant sous le doigt l'élément qu'on vient de toucher
  function redraw(sel) {
    const a = sel && app.querySelector(sel), y = a ? a.getBoundingClientRect().top : null;
    draw();
    const b = y != null && app.querySelector(sel); if (b) window.scrollBy(0, b.getBoundingClientRect().top - y);
  }
  function tick(el) {
    const k = el.dataset.key; if (!BYKEY.has(k)) return;
    const on = !SET.sel.has(k); on ? SET.sel.add(k) : SET.sel.delete(k); SET.last = null;
    if (!on && SET.rev.delete(k)) { const r = el.querySelector('.ms-rv'); if (r) { r.classList.remove('on'); r.setAttribute('aria-pressed', 'false'); } }
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
    refresh();
  }
  function tickAll(gi) {
    const m = model(SET.si); if (!m) return; const own = ownKeys(), g = gi >= 0 ? m.groups[gi] : null;
    const free = (g ? g.cards : m.cards.filter(c => !horsSet(c))).filter(c => !own.has(c.key)); if (!free.length) return;
    const all = free.every(c => SET.sel.has(c.key));
    if (all && !g && free.length >= 10 && !tickAll.ok) return ask('Décocher les ' + free.length + ' cartes cochées ?', 'Tout décocher', () => { tickAll.ok = true; try { tickAll(gi); } finally { tickAll.ok = false; } });
    for (const c of free) { if (all) { SET.sel.delete(c.key); SET.rev.delete(c.key); } else SET.sel.add(c.key); }
    SET.last = null;
    if (g && !all) SET.open.add(g.k); // on montre ce qui vient d'être coché, pour décocher les cartes qu'on n'a pas
    redraw(g ? `.ms-g[data-g="${gi}"]` : '[data-col="tickall"][data-g="-1"]');
  }
  // Exemplaires de ma collection qui viennent de ce set
  const setItems = si => collection.filter(it => { const c = BYKEY.get(it.key); return c && c.s === si; });
  function rmSet() {
    const items = setItems(SET.si), n = items.reduce((t, it) => t + (it.qty || 1), 0); if (!items.length) return;
    ask(n > 1 ? 'Retirer les ' + n + ' cartes de ce set de ta collection ?' : 'Retirer la carte de ce set de ta collection ?', 'Retirer', () => {
      const ids = new Set(items.map(it => it.id));
      collection = collection.filter(it => !ids.has(it.id)); for (const id of ids) markDeleted(id, 'card');
      saveCol(); recordHistory(); SET.last = null;
      redraw('#ms-bar'); toast(n > 1 ? n + ' cartes retirées de ta collection' : 'Retirée de ta collection');
    });
  }
  // Tout décocher : on demande d'abord quand beaucoup de cartes sont cochées
  const nPicked = m => picked(m, ownKeys()).length + revPicked(m).length;
  const sure = (m, go) => { const n = nPicked(m); if (n < 10) return go(); ask('Décocher les ' + n + ' cartes cochées ?', 'Tout décocher', go); };
  function master() {
    const m = model(SET.si); if (!m) return; const own = ownKeys(), o = ownRev(), main = m.cards.filter(c => !horsSet(c));
    if (masterFull(m, own)) return sure(m, () => { for (const c of main) { SET.sel.delete(c.key); SET.rev.delete(c.key); } SET.last = null; redraw('[data-col="master"]'); });
    else for (const c of main) { if (!own.has(c.key)) SET.sel.add(c.key); if (hasRev(c) && !o.has(c.key)) SET.rev.add(c.key); }
    SET.last = null;
    redraw('[data-col="master"]');
  }
  function addSel() {
    const m = model(SET.si); if (!m) return; const cards = picked(m, ownKeys()), rv = revPicked(m); if (!cards.length && !rv.length) return;
    const recs = cards.map(c => blank(c.key, SET.lang, SET.cond, '')).concat(rv.map(c => Object.assign(blank(c.key, SET.lang, SET.cond, ''), { rev: true }))); // date d'achat inconnue : ces cartes comptent depuis le début de la courbe
    collection.push(...recs); saveCol(); recordHistory();
    save('colAdd', { lang: SET.lang, cond: SET.cond });
    SET.last = recs.map(r => r.id); SET.sel.clear(); SET.rev.clear();
    redraw('#ms-bar');
    toast(recs.length > 1 ? recs.length + ' cartes ajoutées à ta collection' : 'Ajoutée à ta collection');
  }
  function undo() {
    const ids = new Set(SET.last || []); if (!ids.size) return;
    const back = collection.filter(it => ids.has(it.id));
    collection = collection.filter(it => !ids.has(it.id));
    for (const it of back) { markDeleted(it.id, 'card'); (it.rev ? SET.rev : SET.sel).add(it.key); }
    saveCol(); recordHistory(); SET.last = null;
    redraw('#ms-bar'); toast('Ajout annulé');
  }

  /* ---------- 2. Ajout rapide après un scan sûr ---------- */
  // st : l'état du scan (app.js). « sûr » = une seule carte possible, dont le numéro et le nom ont été lus sur la photo.
  function scanAdd(st) {
    const c = st && st.sure && st.results && st.results[0]; if (!c || c.x) return '';
    const mine = collection.filter(it => it.key === c.key);
    if (mine.length) {
      const it = mine[mine.length - 1];
      return `<div class="pad col-quick"><b style="font-size:var(--t-m)">Dans ta collection</b><div class="small">${langueH(it.lang)} ${it.grader ? esc((it.grader + ' ' + (it.grade || '')).trim()) : etatH(it.cond, true)} · <button class="linkbtn" data-col="edit" data-id="${esc(it.id)}">Modifier</button></div></div>`;
    }
    // La langue : celle du nom lu sur la carte quand elle se reconnaît, sinon la langue habituelle
    const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'], read = (st.langs || []).filter(l => langs.includes(l)), u = usual(langs);
    const pref = u.lang || prefLang(c), lang = !read.length || read.includes(pref) ? pref : read[0];
    return `<div class="pad col-quick"><button class="btn primary" data-col="quick" data-key="${esc(c.key)}" data-lang="${esc(lang)}" data-cond="${esc(u.cond)}">${PLUS}<span>Ajouter à ma collection</span></button><div class="small"><span>${esc(langName(lang))}</span> · ${esc(condName(u.cond))} · <span>modifiable ensuite</span></div></div>`;
  }
  function quickAdd(key, lang, cond) {
    const c = BYKEY.get(key); if (!c) return;
    const rec = blank(key, lang, COND_RANK[cond] != null ? cond : 'NM', new Date().toISOString().slice(0, 10));
    collection.push(rec); saveCol(); recordHistory(); render();
    toastAction('Ajoutée à ta collection', 'Modifier', () => openItemSheet(key, rec.id));
  }

  /* ---------- 3. Courbe de valeur ---------- */
  // Une courbe par jeu (25/12/2026) : les autres jeux ont leurs relevés depuis le 29 novembre, ils disaient toujours « suivi en cours »
  const CURS = {}, courbeDuJeu = () => CURS[GAME] || (CURS[GAME] = { cle: 'colCurve' + (PKM ? '' : '.' + GAME), sig: '', data: null, wait: '', info: null, failAt: 0 });
  const dayN = s => Math.round(Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') / 864e5);
  const dayS = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const isDay = s => /^\d{4}-\d\d-\d\d/.test(s || '');
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  // Ce dont dépend la courbe : mes cartes, mes scellés, le jour des prix et la devise
  const curSig = () => hash(JSON.stringify([collection.filter(it => BYKEY.has(it.key)).map(it => [it.key, it.lang, it.cond, it.rev ? 1 : 0, it.grader || '', it.val, it.qty, it.cur, it.paid, it.date || '']),
    SEALED ? mesScelles().map(it => [it.pid, it.qty, it.date || '']) : 0, priceDate(), userCur(), rate(userCur()) || 1]));
  async function getJson(u) { try { const r = await fetch(u, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch (e) { return null; } }

  // Valeur de ce que j'ai aujourd'hui, jour par jour : chaque exemplaire vaut sa valeur du jour × (cote de ce jour-là ÷ cote du jour),
  // et ne compte qu'à partir de sa date d'achat. Rend null si les relevés ne sont pas joignables.
  async function buildCurve(CUR) {
    // Tout ce qui dépend du jeu ouvert est lu ici, avant le premier téléchargement : on peut changer de jeu pendant le calcul
    const pkm = PKM, jourPrix = isDay(priceDate()) ? dayN(priceDate()) : null, rows = [];
    for (const it of collection) {
      const c = BYKEY.get(it.key); if (!c) continue; const e = ownValue(it, c); if (!e) continue;
      const ref = !it.grader && c.cm ? price(c) || 0 : 0; // les cartes gradées gardent l'estimation de leur propriétaire
      rows.push({ tot: e.u * (it.qty || 1), date: it.date, cm: ref ? c.cm : 0, f: ref ? histCle(c.cm, c) : '', ref: ref * 100 });
    }
    if (SEALED) for (const it of mesScelles()) { const x = SEALED.byId.get(it.pid), v = x ? prixAff(sPrice(x)) : null; if (v != null) rows.push({ tot: v * (it.qty || 1), date: it.date, cm: 0, f: '', ref: 0 }); }
    if (!rows.length) return { none: true };
    const lis = async f => { if (!HIST.has(f)) { const h = await getJson('historique/' + f + '.json'); if (h && h.p && isDay(h.start)) HIST.set(f, h); } return HIST.get(f); };
    // Les relevés sont rangés en 100 fichiers. On lit ceux qui pèsent le plus dans la collection, dans la limite d'un
    // téléchargement raisonnable (il grossit avec le nombre de jours) ; les cartes des autres fichiers restent à leur valeur du jour.
    const byB = new Map(); for (const r of rows) if (r.f) byB.set(r.f, (byB.get(r.f) || 0) + r.tot);
    const files = [...byB].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    let d0, d1, last; // premier et dernier jour du suivi : un petit fichier pour Pokémon, le premier relevé lu et le jour des prix pour les autres jeux
    if (pkm) {
      if (!CUR.info) CUR.info = await getJson('historique/info.json');
      const info = CUR.info; if (!info || !isDay(info.start) || !isDay(info.last)) { CUR.info = null; return null; }
      d0 = dayN(info.start); d1 = dayN(info.last); last = info.last;
    } else {
      if (!files.length) return { none: true };
      const h = await lis(files[0]); if (!h) return null;
      d0 = dayN(h.start); d1 = jourPrix || d0 + Math.max(...Object.values(h.p).slice(0, 50).map(l => l.length)) - 1; last = dayS(d1);
    }
    const today = jourPrix || d1; d1 = Math.max(d1, today);
    const n = d1 - d0 + 1; if (!(n >= 1) || n > 4000) return null;
    for (const r of rows) r.i0 = Math.max(0, Math.min(n - 1, isDay(r.date) ? dayN(r.date) - d0 : 0));
    const K = Math.max(6, Math.min(100, Math.floor(1200 / (3 + 2 * n)))), picks = new Set(files.slice(0, K));
    await Promise.all([...picks].map(lis));
    if (picks.size && ![...picks].some(b => HIST.has(b))) return null; // aucun relevé joignable : on réessaiera
    const v = new Array(n).fill(0), ti = today - d0; let flat = 0;
    for (const r of rows) {
      const h = r.f && picks.has(r.f) ? HIST.get(r.f) : null, s = h && h.p[r.cm];
      if (s && r.ref > 0) {
        const off = dayN(h.start) - d0, k = new Array(n); let last = null, first = null;
        for (let i = 0; i < n; i++) { const x = s[i - off]; if (x > 0) { last = x; if (first == null) first = x; } k[i] = last; } // un jour sans relevé garde la cote de la veille
        if (first != null) { for (let i = 0; i < n; i++) k[i] = (k[i] == null ? first : k[i]) / r.ref; if (ti >= 0 && ti < n) k[ti] = 1; r.k = k; }
      }
      if (!r.k && r.cm) flat++;
      for (let i = r.i0; i < n; i++) v[i] += r.tot * (r.k ? r.k[i] : 1);
    }
    let f = 0; while (f < n - 1 && !(v[f] > 0)) f++;
    // Écart sur p jours, à cartes égales : seul le mouvement des cotes compte, pas les achats faits entre-temps
    const change = p => {
      const a0 = Math.max(f, n - 1 - p); if (a0 >= n - 1) return null;
      let abs = 0, base = 0;
      for (const r of rows) { const i = Math.max(a0, r.i0), a = r.tot * (r.k ? r.k[i] : 1); abs += r.tot * (r.k ? r.k[n - 1] : 1) - a; base += a; }
      return base > 0 ? { abs, pct: abs / base } : null;
    };
    const span = n - 1 - f;
    return { start: dayS(d0 + f), v: v.slice(f).map(x => Math.round(fromUserToEur(x) * 100) / 100), all: change(span), c7: span >= 7 ? change(7) : null, c30: span >= 30 ? change(30) : null, flat, last };
  }
  async function loadCurve(sig) {
    const CUR = courbeDuJeu(); if (CUR.failAt && Date.now() - CUR.failAt < 60000) return;
    CUR.wait = sig;
    let data = null; try { data = await buildCurve(CUR); } catch (e) { data = null; }
    if (CUR.wait !== sig) return;
    CUR.wait = '';
    if (data) { CUR.failAt = 0; CUR.sig = sig; CUR.data = data; if (!data.none) save(CUR.cle, { sig, data }); }
    else { CUR.failAt = Date.now(); if (!CUR.data) CUR.data = { none: true, fail: true }; }
    if (CUR !== courbeDuJeu()) return; // un autre jeu est ouvert
    const box = document.getElementById('col-curve'), sp = document.getElementById('col-spark');
    if (box) box.innerHTML = curveHtml(CUR.data);
    if (sp) sp.innerHTML = sparkHtml(CUR.data) || spark();
    document.dispatchEvent(new Event('callit:curve')); // l'écran Ma collection pose alors son mouvement sur 30 jours
  }
  // Demande la courbe si mes cartes, les prix ou la devise ont changé, et rend tout de suite la dernière connue
  function curveNow() {
    const CUR = courbeDuJeu(), sig = curSig(), fresh = CUR.sig === sig || CUR.wait === sig;
    if (fresh && CUR.data) return CUR.data;
    const c = load(CUR.cle, null), kept = c ? cleanCurve(c.data) : null;
    if (!fresh) { if (kept && c.sig === sig) { CUR.sig = sig; CUR.data = kept; } else loadCurve(sig); } // déjà calculée aujourd'hui pour ces cartes : rien à retélécharger
    return CUR.data || kept;
  }
  // Une courbe relue sur l'appareil n'est gardée que si elle a la forme attendue (des nombres, une date)
  function cleanCurve(d) {
    if (!d || typeof d !== 'object' || !isDay(d.start) || !Array.isArray(d.v) || !d.v.length || d.v.length > 4000 || !d.v.every(x => typeof x === 'number' && isFinite(x))) return null;
    const ch = c => (c && typeof c.abs === 'number' && typeof c.pct === 'number' && isFinite(c.abs) && isFinite(c.pct) ? { abs: c.abs, pct: c.pct } : null);
    return { start: d.start.slice(0, 10), v: d.v, all: ch(d.all), c7: ch(d.c7), c30: ch(d.c30), flat: Math.max(0, Math.round(+d.flat || 0)), last: String(d.last || '').slice(0, 10) };
  }
  const fmtDay = (s, long) => new Date(s + 'T12:00:00').toLocaleDateString(LOCALE, long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
  // « +12 € · +1,4 % » (un écart de moins d'un centime s'écrit zéro, sans signe moins)
  function chgTxt(c) {
    const abs = Math.abs(c.abs) < 0.005 ? 0 : c.abs, p = abs === 0 ? 0 : c.pct * 100, r = (Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p)) || 0;
    return `${abs >= 0 ? '+' : ''}${ownMoney(abs)} · ${r >= 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %`;
  }
  function curveHtml(d) {
    if (!d) return '';
    if (d.none) return d.fail ? spark() : '';
    if (d.v.length < 2) return `<div class="small" style="line-height:1.45">${F('Courbe de valeur : les cotes sont relevées chaque matin depuis le {0}. Elle apparaît dès le deuxième jour.', esc(fmtDay(d.start, true)))}</div>`;
    const t0 = Date.parse(d.start + 'T12:00:00Z'), pts = d.v.map((x, i) => [new Date(t0 + i * 864e5), x]);
    const figs = [d.c7 ? ['Sur 7 jours', d.c7] : null, d.c30 ? ['Sur 30 jours', d.c30] : null].filter(Boolean);
    if (!figs.length && d.all) figs.push([F('Depuis le {0}', esc(fmtDay(d.start))), d.all]);
    return `<b style="font-size:var(--t-m)">Valeur jour après jour</b>
    ${figs.length ? `<div class="row" style="gap:18px;margin-top:4px;flex-wrap:wrap">${figs.map(([l, c]) => `<div><div class="small">${l}</div><b class="num ${c.abs > -0.005 ? 'gain' : 'loss'}">${chgTxt(c)}</b></div>`).join('')}</div>` : ''}
    ${lineChart(pts, 'Valeur de ma collection jour après jour')}
    <div class="small" style="margin-top:6px;line-height:1.45">${F('Tes cartes d’aujourd’hui, chacune comptée à partir de sa date d’achat. Les écarts ne comptent que le mouvement des cotes, pas tes achats.')}${d.flat ? ' ' + (d.flat > 1 ? F('{0} cartes ne sont pas encore suivies jour par jour : elles restent à leur valeur du jour.', d.flat) : F('Une carte n’est pas encore suivie jour par jour : elle reste à sa valeur du jour.')) : ''}</div>`;
  }
  function sparkHtml(d) {
    if (!d || d.none || !d.v || d.v.length < 2) return '';
    const v = d.v, mn = Math.min(...v), mx = Math.max(...v), w = 350, hh = 56, n = v.length;
    const path = v.map((x, i) => `${(i / (n - 1) * w).toFixed(1)} ${(hh - 4 - (mx === mn ? 0.5 : (x - mn) / (mx - mn)) * (hh - 8)).toFixed(1)}`).join(' L');
    return `<svg class="spark" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none" role="img" aria-label="Évolution de la valeur"><path d="M${path}" fill="none" stroke="var(--gain)" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  }
  const hasCards = () => collection.some(it => BYKEY.has(it.key));

  /* ---------- 4. Cartes à revendre ---------- */
  // Sur un exemplaire : sell (à revendre) et goal (prix visé pour une carte, dans la devise de saisie it.cur, comme le prix payé).
  // Frais de vente : un pourcentage du prix de vente, réglable (S.sellFee). 5 % au départ : la commission de Cardmarket.
  const fee = () => { const k = +S.sellFee; return S.sellFee != null && S.sellFee !== '' && k >= 0 && k <= 50 ? k : 5; };
  const net = x => x * (1 - fee() / 100);
  const feeTxt = () => fee().toLocaleString(LOCALE) + ' %';
  const goalOf = it => (it.sell && it.goal > 0 ? toUser(curToEur(it.goal, it.cur)) : null); // dans la devise affichée
  const paidOf = it => (it.paid != null ? toUser(ownPaid(it)) : null);
  const metaOf = (it, c) => [exH(it), esc(setName(c.set)), (it.qty || 1) > 1 ? it.qty + ' ×' : ''].filter(Boolean).join(' · '); // HTML : drapeau et pastille d'état
  const signed = x => { const y = Math.abs(x) < 0.005 ? 0 : x; return (y >= 0 ? '+' : '') + ownMoney(y); };
  // Mes cartes à revendre. est : estimation d'un exemplaire ; gain : ce qu'il resterait de plus que le prix payé, frais déduits ;
  // hit : l'estimation a atteint le prix visé. Celles qui l'ont atteint viennent en premier.
  function sellRows() {
    const out = [];
    for (const it of collection) {
      if (!it.sell) continue; const c = BYKEY.get(it.key); if (!c) continue;
      const e = ownValue(it, c), est = e ? e.u : null, goal = goalOf(it), paid = paidOf(it);
      out.push({ it, c, n: it.qty || 1, est, goal, paid, gain: est != null && paid != null ? net(est) - paid : null, hit: est != null && goal != null && est >= goal - 0.004 });
    }
    return out.sort((a, b) => b.hit - a.hit || (b.est || 0) * b.n - (a.est || 0) * a.n);
  }
  // Alerte : un prix visé atteint se signale jusqu'à ce que la page « À revendre » ait été ouverte (noté sur l'appareil).
  // Si l'estimation repasse sous le prix visé, ou si le prix visé change, la prochaine fois sera signalée de nouveau.
  const fresh = rows => { const seen = load('sellSeen', {}); return rows.filter(r => r.hit && seen[r.it.id] !== r.it.goal); };
  function keepSeen(rows, all) {
    const seen = load('sellSeen', {}), next = {};
    for (const r of rows) if (r.hit && (all || seen[r.it.id] === r.it.goal)) next[r.it.id] = r.it.goal;
    for (const it of collection) if (it.sell && !BYKEY.has(it.key) && seen[it.id] != null) next[it.id] = seen[it.id]; // carte d'un autre jeu : déjà signalée, elle le reste (24/12/2026)
    if (JSON.stringify(seen) !== JSON.stringify(next)) save('sellSeen', next);
  }
  const hitTxt = f => (f.length > 1 ? esc(f.length + ' cartes ont atteint ton prix d’alerte') : F('{0} a atteint ton prix d’alerte', esc(cardName(f[0].c))));
  function alertHtml(rows) {
    const f = fresh(rows || sellRows()); if (!f.length) return '';
    return `<a class="col-alert" href="#/revente"><span class="col-dot" aria-hidden="true"></span><b>${hitTxt(f)}</b><span class="col-go">Voir</span></a>`;
  }
  // Une fois par ouverture de l'appli : l'alerte avec la carte (alerte-prix.js). Les envies trouvées à leur prix passent avant.
  let warned = false;
  function warn() {
    if (warned) return; warned = true;
    keepSeen(sellRows(), false);
    const vente = () => {
      const f = fresh(sellRows()); if (!f.length || parseHash().parts[0] === 'revente' || document.querySelector('.col-alert')) return null; // la page le dit déjà
      const r = f[0]; return { cartes: f.map(x => x.c), href: '#/revente', titre: F('Prix de vente atteint'), sous: f.length > 1 ? esc(f.slice(0, 3).map(x => cardName(x.c)).join(', ')) : `<span class="ok num">${ownMoney(r.est)}</span> · ${esc(cardName(r.c))}` };
    };
    setTimeout(() => { if (window.CallItAlerte) CallItAlerte.ouverture(vente); }, 1500);
  }

  const SELL = { all: false, pre: null, det: false };
  function sellLine(r) {
    const { it, c, n, est, goal, paid, gain, hit } = r;
    const sums = [paid != null ? `<span>payé</span> <span class="num">${ownMoney(paid)}</span>` : '<span>prix payé à indiquer</span>', goal != null ? `<span>alerte à</span> <span class="num">${ownMoney(goal)}</span>` : '', n > 1 && (paid != null || goal != null) ? '<span>par carte</span>' : ''].filter(Boolean).join(' · ');
    // Mouvement de la cote, le même que sur la fiche de la carte (rien si la cote est peu sûre ou si la carte est gradée)
    const d = PKM && !it.grader ? evolSur(c) : null;
    const more = [hit ? '<span class="rs-hit">Alerte atteinte</span>' : '', d != null ? `<span>${pct(d)} <span>sur 30 j</span></span>` : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="line rs-line" data-col="sellrow" data-id="${esc(it.id)}"><span class="thumb">${cimg(c, { lang: it.lang, it })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${metaOf(it, c)}</span><span class="rs-m">${sums}</span>${more ? `<span class="rs-m">${more}</span>` : ''}</span><span class="px"><b class="num">${est != null ? ownMoney(est * n) : '—'}</b>${gain != null ? `<span class="${gain > -0.005 ? 'gain' : 'loss'}" style="font-weight:600"><span class="num">${signed(gain * n)}</span> <span>net</span></span>` : ''}</span></button>`;
  }
  function pickLine({ it, c, e }) {
    const paid = paidOf(it);
    return `<button type="button" class="line rs-line" data-col="sellpick" data-id="${esc(it.id)}"><span class="thumb">${cimg(c, { lang: it.lang, it })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${metaOf(it, c)}</span></span><span class="px"><b class="num">${e ? ownMoney(e.u) : '—'}</b>${paid != null ? `<span><span>payé</span> <span class="num">${ownMoney(paid)}</span></span>` : ''}</span></button>`;
  }
  // Un seul écran « Vendre » (17/12/2026, test avec 6 profils) : les cartes à revendre et les cartes vendues, deux volets du même écran
  // 29/12/2026 (Jérémie : « il faut encore alléger un petit peu tout ça ») : le jeu est à droite du titre (jeuTitre, app.js) au lieu d'une rangée
  // de boutons, et le total tient dans un bloc d'une ligne, comme la valeur de Ma collection ; les frais et le prix payé se déplient dessous.
  /* 29/12/2026 (Jérémie : « le +43,71 et -20 % net, ça fait deux [chiffres] rouges… on met l'un des deux en haut à côté des deux boutons
     à revendre et vendues ? ») : le pourcentage monte à côté des deux boutons, le montant reste près du total. */
  const vdPc = (gain, base) => (base > 0 ? `<b class="vd-pc num ${gain > -0.005 ? 'gain' : 'loss'}" data-noi18n>${gain > -0.005 ? '+' : ''}${Math.round(gain / base * 100) || 0}\u00a0%</b>` : '');
  const topVendre = (v, pc) => `<div class="top srch-top">${backBtn()}<h1 class="title">${esc(F('Vendre'))}</h1>${jeuTitre((v === 'vendues' ? soldCol : collection.filter(it => it.sell)).map(x => [gameOf(x.key), x.qty || 1]))}</div><div class="pad vd-seg"><div class="face" role="group" aria-label="${esc(F('Vendre'))}">${[['revente', 'À revendre'], ['vendues', 'Vendues']].map(([k, l]) => `<button type="button" data-col="vdseg" data-v="${k}" aria-pressed="${k === v}">${esc(F(l))}</button>`).join('')}</div>${pc || ''}</div>`;
  const vdLigne = (l, v) => `<div class="vd-l"><span>${l}</span><b class="num">${v}</b></div>`;
  const vdBloc = (lab, total, gainH, det) => `<div class="pad vd-tot"><div class="vd-val${SELL.det ? ' open' : ''}"><div class="vd-vh"><div class="vd-vm"><span class="vd-lab">${lab}</span><span class="vd-vl"><b class="vd-big num">${total}</b>${gainH}</span></div>${det ? `<button type="button" class="cp-pl" data-col="vddet" aria-expanded="${!!SELL.det}" aria-controls="vd-det" aria-label="${esc(SELL.det ? F('Masquer le détail') : F('Voir le détail'))}">${chevBas}</button>` : ''}</div>${det ? `<div class="vd-det${SELL.det ? ' ouvert' : ''}" id="vd-det"${SELL.det ? '' : ' inert'}><div><div class="vd-dd">${det}</div></div></div>` : ''}</div></div>`;
  function viewSell() {
    const rows = sellRows();

    keepSeen(rows, true); // la page est ouverte : les prix visés atteints sont vus
    let value = 0, paid = 0, gain = 0, base = 0, noPaid = 0, cards = 0;
    for (const r of rows) { cards += r.n; if (r.est != null) value += r.est * r.n; if (r.paid == null) noPaid += r.n; else { paid += r.paid * r.n; if (r.est != null) { gain += r.gain * r.n; base += r.paid * r.n; } } }
    const frais = `<label class="vd-l vd-fee"><span>Frais de vente (%)</span><input data-col="fee" inputmode="decimal" maxlength="5" autocomplete="off" value="${esc(fee().toLocaleString(LOCALE))}"></label>
      <div class="small">Souvent sans frais sur eBay pour un particulier, environ 5 % sur Cardmarket. Hors frais d’envoi.</div>`;
    const sum = rows.length ? vdBloc(`<span>${nCards(cards)}</span> · <span>estimation du jour</span>`, ownMoney(value),
      base > 0 ? `<span class="vd-g"><b class="num ${gain > -0.005 ? 'gain' : 'loss'}">${signed(gain)}</b> <span>net</span></span>` : '',
      `${fee() > 0 ? vdLigne('Après frais de vente', ownMoney(net(value))) : ''}${vdLigne('Payé', ownMoney(paid))}${frais}${noPaid ? `<div class="small">${noPaid > 1 ? noPaid + ' cartes sans prix payé : elles ne comptent pas dans le bénéfice.' : '1 carte sans prix payé : elle ne compte pas dans le bénéfice.'}</div>` : ''}`)
      + `<div class="list vd-liste">${rows.map(sellLine).join('')}</div>`
      : `<div class="pad" style="margin-top:16px"><div class="panel stack"><b>Aucune carte à revendre pour l’instant</b><div class="sub">Choisis une carte ci-dessous, coche « À revendre » et indique à partir de quel prix t’alerter.</div></div></div>`;
    const feeBox = `<div class="pad" style="margin-top:16px"><div class="panel stack" style="gap:8px"><label class="field rs-fee">Frais de vente (%)<input data-col="fee" inputmode="decimal" maxlength="5" autocomplete="off" value="${esc(fee().toLocaleString(LOCALE))}"></label>
    <div class="small" style="line-height:1.45">Souvent sans frais sur eBay pour un particulier, environ 5 % sur Cardmarket. Hors frais d’envoi.</div></div></div>`;
    const others = collection.filter(it => !it.sell && BYKEY.has(it.key)).map(it => { const c = BYKEY.get(it.key); return { it, c, e: ownValue(it, c) }; }).sort((a, b) => (b.e ? b.e.u : 0) - (a.e ? a.e.u : 0));
    const shown = SELL.all ? others : others.slice(0, 8);
    const pick = others.length ? `<div class="sect"><h2 class="h2">Ajouter une carte à revendre</h2></div><div class="list">${shown.map(pickLine).join('')}</div>
    ${others.length > shown.length ? `<div class="pad" style="margin-top:14px"><button class="btn" data-col="sellall">Voir toutes mes cartes (${others.length})</button></div>` : ''}`
      : !rows.length ? `<div class="pad" style="margin-top:14px"><a class="btn primary" href="#/recherche">Chercher une carte</a></div>` : '';
    const note = `<div class="pad" style="margin-top:16px"><div class="note">${F('Estimation : cote {0} du jour, ajustée selon l’état et la langue.', esc(SRC()))}</div></div>`;
    return topVendre('revente', rows.length ? vdPc(gain, base) : '') + sum + pick + (rows.length ? '' : feeBox) + note + tabs('collection');
  }
  // Fiche d'un exemplaire (app.js) : la case « À revendre », le prix visé et ce qu'il en resterait
  function sellFields(it) {
    const on = !!(it && (it.sell || SELL.pre === it.id)); SELL.pre = null;
    const g = it && it.goal != null ? String(saisi(it.goal, it.cur)).replace('.', ',') : '';
    return `<label class="rs-chk"><input type="checkbox" name="sell" ${on ? 'checked' : ''}><span>À revendre</span></label>
  <label class="field" data-show="sell">${esc(F('M’alerter à partir de ({0}, facultatif)', userCur()))}<input name="goal" inputmode="decimal" placeholder="ex. 60" value="${esc(g)}"></label>
  <div class="small" data-show="sell" data-sellnote style="line-height:1.45"></div>${it ? `<a class="linkbtn" data-show="sell" href="#/vendre/${encodeURIComponent(it.key)}" style="align-self:flex-start">${esc(F('Créer une annonce'))}</a>` : ''}`;
  }
  // x : l'exemplaire tel que la fiche le décrit (montants dans la devise affichée)
  function sellSync(f, x, c) {
    const on = !!(f.sell && f.sell.checked);
    // Case décochée : les champs déjà montrés restent là, grisés, au lieu de disparaître (la feuille descendait de 160 px sous le doigt, 25/12/2026)
    f.querySelectorAll('[data-show="sell"]').forEach(el => { if (on) el._vu = true; el.style.display = on || el._vu ? '' : 'none'; el.style.opacity = on ? '' : '.4'; el.inert = !on; });
    const box = f.querySelector('[data-sellnote]'); if (!box || !on) return;
    const e = ownValue(x, c), est = e ? e.u : null, bits = [];
    if (x.goal > 0) {
      const keep = net(x.goal);
      if (fee() > 0) bits.push(F('Il te resterait {0} après {1} de frais de vente.', `<b class="num">${ownMoney(keep)}</b>`, esc(feeTxt())));
      if (x.paid != null) bits.push(F('Bénéfice : {0} par rapport à ton prix d’achat.', `<b class="num ${keep - x.paid > -0.005 ? 'gain' : 'loss'}">${signed(keep - x.paid)}</b>`));
      if (x.grader) bits.push(esc(F('Carte gradée : l’alerte suit ta propre estimation.')));
      else if (est != null) bits.push(est >= x.goal - 0.004 ? F('L’estimation du jour ({0}) atteint déjà ce prix.', `<span class="num">${ownMoney(est)}</span>`) : F('Estimation du jour : {0}. Tu auras une alerte dans l’appli quand elle atteindra ce prix.', `<span class="num">${ownMoney(est)}</span>`));
    } else bits.push(esc(F('Indique un prix pour être alerté dans l’appli quand l’estimation de ta carte l’atteint.')));
    box.innerHTML = bits.map(b => `<div>${b}</div>`).join('');
  }

  /* ---------- 5. Photographier ma carte ----------
     La photo de MON exemplaire remplace l'image officielle : dans ma collection, sur la page « À revendre » et sur sa fiche.
     Elle reste sur l'appareil (base locale du navigateur) : elle n'est envoyée nulle part, pas même au compte.
     Deux tailles par photo : une petite pour les listes, une grande pour la regarder de près.
     Quand les bords de la carte se voient bien, la photo est remise à plat et recadrée sur la carte (les outils du
     centrage, redresse.js) ; sinon elle est gardée entière. */
  const PH = { ok: typeof indexedDB !== 'undefined', db: null, urls: new Map(), live: new Set(), sheet: null }; // live : photos dont l'exemplaire a été vu dans la collection depuis l'ouverture
  let CARD_R = GAME === 'ygo' ? 86 / 59 : 88 / 63; // hauteur / largeur d'une carte
  // Base locale « callit-photos » : t = petites images, f = grandes ; la clé est l'identifiant de l'exemplaire
  const phOpen = () => PH.db || (PH.db = new Promise((ok, ko) => {
    const r = indexedDB.open('callit-photos', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('t'); r.result.createObjectStore('f'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('blocked'));
  }));
  const phTx = (mode, fn) => phOpen().then(db => new Promise((ok, ko) => {
    const t = db.transaction(['t', 'f'], mode); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error || new Error('idb'));
    fn(t.objectStore('t'), t.objectStore('f'));
  }));
  const phCount = () => save('photos', PH.urls.size); // noté avec les réglages : « Tout effacer » l'enlève, et les photos partent alors aussi
  const phFree = id => { const u = PH.urls.get(id); if (u) URL.revokeObjectURL(u); PH.urls.delete(id); PH.live.delete(id); };
  async function phPut(id, made) {
    await phTx('readwrite', (t, f) => { t.put(made.thumb, id); f.put(made.full, id); });
    phFree(id); PH.urls.set(id, URL.createObjectURL(made.thumb)); PH.live.add(id); phCount();
    // Demande au navigateur de ne pas effacer ces photos s'il manque de place
    if (!PH.asked) { PH.asked = true; try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {} }
  }
  async function phDel(ids) {
    await phTx('readwrite', (t, f) => { for (const id of ids) { t.delete(id); f.delete(id); } });
    ids.forEach(phFree); phCount();
  }
  const phFull = id => phOpen().then(db => new Promise((ok, ko) => { const r = db.transaction('f').objectStore('f').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ko(r.error); }));
  // À l'ouverture : les petites images sont prêtes pour les listes. Les photos d'exemplaires retirés depuis partent.
  function phStart() {
    if (!PH.ok) return;
    phOpen().then(db => new Promise((ok, ko) => { const t = db.transaction('t'), st = t.objectStore('t'), k = st.getAllKeys(), v = st.getAll(); t.oncomplete = () => ok([k.result, v.result]); t.onerror = t.onabort = () => ko(t.error); }))
      .then(([keys, vals]) => {
        if (!keys.length) return;
        const have = new Set(collection.map(it => it.id)), wiped = load('photos', null) == null, gone = [];
        // Collection vide au démarrage : on ne retire rien (sauf après « Tout effacer »), au cas où elle n'aurait pas pu être lue.
        keys.forEach((id, i) => { if (wiped || (collection.length && !have.has(id))) gone.push(id); else { PH.urls.set(id, URL.createObjectURL(vals[i])); if (have.has(id)) PH.live.add(id); } });
        if (gone.length) phTx('readwrite', (t, f) => { for (const id of gone) { t.delete(id); f.delete(id); } }).catch(() => {});
        phCount();
        if (PH.urls.size && DB && S.face) render(true);
      }).catch(() => { PH.ok = false; });
  }
  // Pendant l'utilisation : un exemplaire retiré (fiche, autre appareil, sauvegarde importée) emporte sa photo.
  // Seulement s'il a été vu dans la collection depuis l'ouverture : une photo gardée par précaution au démarrage n'est pas touchée.
  function phSweep() {
    if (!PH.live.size) return;
    const have = new Set(collection.map(it => it.id)), gone = [...PH.live].filter(id => !have.has(id));
    if (gone.length) phDel(gone).catch(() => {});
  }

  const loadImg = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error('image')); im.src = src; });
  const toBlob = (cv, q) => new Promise((ok, ko) => cv.toBlob(b => (b ? ok(b) : ko(new Error('image'))), 'image/jpeg', q));
  // Une zone de src (image ou dessin), ramenée à w × h
  function piece(src, w, h, sx, sy, sw, sh) {
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h));
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
    if (sw) g.drawImage(src, sx, sy, sw, sh, 0, 0, cv.width, cv.height); else g.drawImage(src, 0, 0, cv.width, cv.height);
    return cv;
  }
  // La photo choisie, ramenée à 1 600 px au plus (les téléphones en donnent 4 000)
  async function phWork(file) {
    const u = URL.createObjectURL(file);
    try { const im = await loadImg(u), w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) throw new Error('image'); const k = Math.min(1, 1600 / Math.max(w, h)); return piece(im, w * k, h * k); }
    finally { URL.revokeObjectURL(u); }
  }
  // La forme trouvée a-t-elle bien les proportions d'une carte (à 12 % près, pour une photo prise un peu de biais) ?
  // Sinon c'est autre chose (un boîtier de carte gradée, un classeur…) et la remettre à plat la déformerait.
  function cardLike(q, w, h) {
    const P = q.map(([x, y]) => [x * w, y * h]), len = (a, b2) => Math.hypot(a[0] - b2[0], a[1] - b2[1]);
    const k = ((len(P[0], P[3]) + len(P[1], P[2])) / (len(P[0], P[1]) + len(P[3], P[2]))) / CARD_R;
    return k > 0.88 && k < 1.12;
  }
  // Rend la grande et la petite image. cropped : la carte a été trouvée, remise à plat et recadrée.
  async function phMake(work, whole) {
    const R = window.CallItRedresse; let card = null;
    if (!whole && R) {
      try { const im = await loadImg(work.toDataURL('image/jpeg', 0.92)), det = R.detectCorners(im); if (det && det.ok && cardLike(det.q, work.width, work.height)) card = await loadImg(R.warp(im, det.q, 0)); } catch (e) { card = null; }
    }
    let full, thumb;
    if (card) {
      const w = Math.min(800, card.naturalWidth), h = w * card.naturalHeight / card.naturalWidth;
      full = piece(card, w, h); thumb = piece(card, 360, 360 * h / w);
    } else {
      const k = Math.min(1, 1200 / Math.max(work.width, work.height)); full = piece(work, work.width * k, work.height * k);
      const cw = Math.min(work.width, work.height / CARD_R), ch = cw * CARD_R; // la petite : le milieu de la photo, au format d'une carte
      thumb = piece(work, 360, 360 * CARD_R, (work.width - cw) / 2, (work.height - ch) / 2, cw, ch);
    }
    return { full: await toBlob(full, 0.85), thumb: await toBlob(thumb, 0.8), cropped: !!card };
  }

  // Le bloc photo de la fiche d'un exemplaire (app.js). Pour un nouvel exemplaire, la photo attend que la fiche soit validée.
  const PH_KEPT = 'Ta photo remplace l’image officielle dans ta collection. Elle reste sur cet appareil.';
  function photoField(it, c) {
    if (!PH.ok) return '';
    if (PH.sheet && PH.sheet.url) URL.revokeObjectURL(PH.sheet.url);
    PH.sheet = { id: it ? it.id : null, c, lang: it ? it.lang : null, before: new Set(collection.map(x => x.id)), made: null, url: null, work: null, busy: false, changed: false, hooked: false, closed: false, to: null, msg: '', err: false };
    return `<div class="ph-box" data-ph>${phInner()}</div>`;
  }
  function phInner() {
    const s = PH.sheet, u = s.url || (s.id && PH.urls.get(s.id)) || '';
    const pick = (label, cam) => `<label class="btn small">${cam ? icon('camera', 16) : ''}<span>${label}</span><input type="file" accept="image/*"${cam ? ' capture="environment"' : ''} class="sr" data-col="photo"></label>`;
    const left = u ? `<button type="button" class="ph-thumb" data-col="phzoom" aria-label="Agrandir la photo"><span class="cimg own"><img src="${esc(u)}" alt=""></span></button>` : `<span class="ph-thumb">${cimg(s.c, s.lang ? { lang: s.lang } : {})}</span>`;
    const msg = `<div class="small${s.err ? ' ph-err' : ''}" role="status">${esc(s.msg || PH_KEPT)}</div>`;
    if (s.busy) return `${left}<div class="ph-side"><div class="small" role="status">Préparation de la photo…</div></div>`;
    if (!u) return `${left}<div class="ph-side"><div class="row ph-btns">${pick('Photographier ma carte', true)}${pick('Choisir dans la galerie', false)}</div>${msg}</div>`;
    return `${left}<div class="ph-side"><b>Ma photo</b>${msg}<div class="row ph-btns">${pick('Changer la photo', false)}<button type="button" class="btn small" data-col="phdel">Retirer la photo</button></div>${s.work ? '<button type="button" class="ph-link" data-col="phwhole">Garder la photo entière</button>' : ''}</div>`;
  }
  const phBox = () => document.querySelector('dialog.sheet [data-ph]');
  const phPaint = () => { const box = phBox(); if (box) box.innerHTML = phInner(); };
  // Quand la fiche se ferme : la photo d'un nouvel exemplaire le rejoint s'il a été ajouté ; l'écran derrière se met à jour.
  function phHook() {
    const s = PH.sheet, box = phBox(), d = box && box.closest('dialog'); if (!d || s.hooked) return; s.hooked = true;
    d.addEventListener('close', () => {
      const nu = d.returnValue === 'ok' && !s.id ? collection.find(x => x.key === s.c.key && !s.before.has(x.id)) : null, made = s.made;
      s.closed = true; s.to = d.returnValue === 'delete' ? null : s.id || (nu && nu.id) || null; // l'exemplaire qui garde la photo, s'il existe
      if (s.url) { URL.revokeObjectURL(s.url); s.url = null; }
      s.made = s.work = null;
      if (nu && made) phPut(nu.id, made).then(() => render(true), () => toast('La photo n’a pas pu être gardée sur cet appareil'));
      else if (s.changed && s.to && d.returnValue !== 'ok') render(true); // fiche validée : app.js vient déjà de refaire l'écran
    });
  }
  // Garde la photo préparée : tout de suite pour un exemplaire qui existe, en attente pour un nouveau.
  // Si la fiche s'est refermée pendant la préparation, la photo rejoint quand même son exemplaire.
  async function phKeep(s, made, work) {
    if (s.closed) { if (s.to) { await phPut(s.to, made); render(true); } return; }
    if (s.id) await phPut(s.id, made);
    else { if (s.url) URL.revokeObjectURL(s.url); s.made = made; s.url = URL.createObjectURL(made.thumb); }
    s.work = made.cropped ? work : null; s.changed = true; s.err = false;
    s.msg = made.cropped ? 'Photo remise à plat et recadrée sur la carte.' : work && window.CallItRedresse ? 'Bords de la carte pas trouvés : la photo est gardée entière. Sur un fond uni, elle se recadre toute seule.' : '';
  }
  // job(s, saving) prépare puis garde la photo ; saving() est appelé quand l'image est lue et qu'il ne reste qu'à la garder
  async function phRun(job) {
    const s = PH.sheet; if (!s || s.busy) return;
    phHook(); s.busy = true; phPaint();
    let read = false;
    try { await job(s, () => { read = true; }); }
    catch (e) { s.err = true; s.msg = read ? 'La photo n’a pas pu être gardée sur cet appareil.' : 'Cette image n’a pas pu être lue.'; if (s.closed) toast(read ? 'La photo n’a pas pu être gardée sur cet appareil' : 'Cette image n’a pas pu être lue'); }
    s.busy = false; if (PH.sheet === s && !s.closed) phPaint();
  }
  // Une carte gradée est dans un boîtier, plus haut qu'une carte : sa photo est gardée entière.
  const phGraded = () => { const box = phBox(), f = box && box.closest('form'); return !!(f && f.grader && f.grader.value); };
  const phPick = file => phRun(async (s, saving) => { const whole = phGraded(), work = await phWork(file), made = await phMake(work, whole); saving(); await phKeep(s, made, whole ? null : work); });
  const phWhole = () => { const work = PH.sheet && PH.sheet.work; if (work) phRun(async (s, saving) => { const made = await phMake(work, true); saving(); await phKeep(s, made, null); }); };
  function phRemove() {
    const s = PH.sheet; if (!s || s.busy) return;
    phHook(); s.changed = true; s.work = null; s.msg = ''; s.err = false;
    if (s.url) { URL.revokeObjectURL(s.url); s.url = null; } s.made = null;
    if (s.id && PH.urls.has(s.id)) phDel([s.id]).then(phPaint, phPaint); else phPaint();
  }
  // La photo en grand, par-dessus la fiche ; un appui la referme
  async function phZoom() {
    const s = PH.sheet; if (!s) return;
    let blob = s.made ? s.made.full : null;
    if (!blob && s.id) { try { blob = await phFull(s.id); } catch (e) { blob = null; } }
    if (!blob) return;
    const u = URL.createObjectURL(blob), d = document.createElement('dialog'); d.className = 'ph-view';
    d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="Fermer"><img src="${esc(u)}" alt=""></button></form>`;
    document.body.appendChild(d); d.addEventListener('close', () => { URL.revokeObjectURL(u); d.remove(); }); d.showModal();
  }
  // Une image de carte (cimg, app.js) : la photo de cet exemplaire, s'il en a une
  const photo = (it, c, o) => { const u = it && PH.urls.get(it.id); return u ? `<div class="cimg own"><img loading="${o && o.eager ? 'eager' : 'lazy'}" decoding="async" alt="${esc(cardName(c))}" src="${esc(u)}">${o && o.badge ? `<span class="badge">${esc(o.badge)}</span>` : ''}</div>` : ''; };

  /* ---------- 5. Cartes vendues : le gain réel (30/11/2026) ----------
     « Vendu » sur la fiche d'un exemplaire : prix de vente d'une carte, quantité, date, frais de vente. L'exemplaire sort de la collection
     et la vente est gardée ici, en euros (prix et prix payé ramenés en euros au moment de la vente), pour que le gain ne bouge plus avec les taux.
     Gain réel d'une vente = (prix de vente × (1 − frais) − prix payé) × quantité ; une vente sans prix payé ne compte pas dans le gain.
     Gardées sur l'appareil (clé « sold ») : la table des comptes n'accepte pas encore ce type de ligne. */
  let soldCol = (load('sold', []) || []).filter(x => x && x.id && x.key && x.price >= 0);
  const saveSold = () => save('sold', soldCol);
  const numIn = el => { const x = parseFloat(String(el && el.value || '').replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : null; };
  const soldNet = s => s.price * (1 - (s.fee || 0) / 100);
  const soldGain = s => (s.paid != null ? (soldNet(s) - s.paid) * (s.qty || 1) : null);
  // Les ventes du jeu ouvert, comme la valeur de Ma collection. Avant (24/12/2026), celles des autres jeux étaient dans la même liste, sans
  // image et avec leur code (« mtg:sld:678 ») à la place du nom : leurs cartes ne sont pas chargées.
  const sesVentes = () => soldCol.filter(s => gameOf(s.key) === GAME);
  function soldSum() {
    let n = 0, net = 0, gain = 0, base = 0, noPaid = 0;
    for (const s of sesVentes()) { const q = s.qty || 1; n += q; net += soldNet(s) * q; const g = soldGain(s); if (g == null) noPaid += q; else { gain += g; base += s.paid * q; } }
    return { n, net: toUser(net), gain: toUser(gain), base: toUser(base), noPaid };
  }
  function openSold(id) {
    const it = collection.find(x => x.id === id), c = it && BYKEY.get(it.key); if (!c) return;
    const q = it.qty || 1, paidE = ownPaid(it), e = ownValue(it, c);
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b style="font-size:var(--t-l)">${esc(F('Vendu : {0}', cardName(c)))}</b><span class="sub">${metaOf(it, c)}</span></div>
  <div class="row"><label class="field" style="flex:1">${esc(F('Prix de vente d’une carte ({0})', userCur()))}<input name="price" inputmode="decimal" placeholder="${e ? esc(String(Math.round(e.u * 100) / 100).replace('.', ',')) : 'ex. 25'}" required></label>${q > 1 ? `<label class="field" style="width:96px">${esc(F('Quantité'))}<input name="qty" type="number" min="1" max="${q}" value="${q}"></label>` : ''}</div>
  <div class="row"><label class="field" style="flex:1">${esc(F('Date de vente'))}<input name="date" type="date" value="${new Date().toISOString().slice(0, 10)}"></label><label class="field" style="width:120px">${esc(F('Frais (%)'))}<input name="fee" inputmode="decimal" value="${esc(fee().toLocaleString(LOCALE))}"></label></div>
  <div class="note" data-gain></div>
  <div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(F('Annuler'))}</button><button class="btn primary" value="ok">${esc(F('Enregistrer la vente'))}</button></div></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), box = f.querySelector('[data-gain]');
    const read = () => { const price = numIn(f.price), k = numIn(f.fee), n = f.qty ? Math.min(q, Math.max(1, parseInt(f.qty.value, 10) || 1)) : 1; return { price, fee: k != null && k >= 0 && k <= 50 ? k : fee(), n }; };
    function sync() {
      const r = read();
      if (r.price == null) { box.innerHTML = esc(F('Indique le prix auquel tu l’as vendue.')); return; }
      const net1 = r.price * (1 - r.fee / 100);
      if (paidE == null) { box.innerHTML = F('Tu touches {0}.', `<b class="num">${ownMoney(net1 * r.n)}</b>`) + ' ' + esc(F('Sans prix payé sur cette carte, le gain réel ne peut pas être calculé.')); return; }
      const g = (net1 - toUser(paidE)) * r.n;
      box.innerHTML = F('Gain réel : {0}', `<b class="num ${g > -0.005 ? 'gain' : 'loss'}">${signed(g)}</b>`) + `<div class="small" style="margin-top:4px">${esc(F('{0} touchés, frais déduits, pour {1} payés', ownMoney(net1 * r.n), ownMoney(toUser(paidE) * r.n)))}</div>`;
    }
    f.addEventListener('input', sync); sync();
    d.addEventListener('close', () => {
      const r = read();
      if (d.returnValue === 'ok' && r.price != null && r.price >= 0) {
        const s = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: it.key, lang: it.lang, cond: it.cond, rev: !!it.rev, grader: it.grader || '', grade: it.grade || '',
          qty: r.n, price: curToEur(r.price, userCur()), paid: paidE, fee: r.fee, date: f.date.value || new Date().toISOString().slice(0, 10), from: it.id };
        const before = JSON.stringify(it), was = collection.indexOf(it);
        if (r.n >= q) { collection = collection.filter(x => x !== it); markDeleted(it.id, 'card'); } else it.qty = q - r.n;
        soldCol.unshift(s); saveSold(); saveCol(); recordHistory(); render();
        toastAction(F('Vente notée'), motDefaire(), () => { // remet l'exemplaire tel qu'il était
          soldCol = soldCol.filter(x => x !== s); saveSold();
          const back = JSON.parse(before), cur = collection.find(x => x.id === back.id);
          if (cur) Object.assign(cur, back); else { collection.splice(Math.max(0, Math.min(was, collection.length)), 0, back); deletedIds = deletedIds.filter(x => x.id !== back.id); save('deletedIds', deletedIds); }
          saveCol(); recordHistory(); render();
        });
      }
      d.remove();
    });
    d.showModal(); setTimeout(() => f.price.focus(), 50);
  }
  function soldLine(s) {
    const c = BYKEY.get(s.key), q = s.qty || 1, g = soldGain(s);
    const when = new Date(s.date + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
    const meta = [esc(when), langueH(s.lang) + ' ' + (s.grader ? esc((s.grader + ' ' + s.grade).trim()) : etatH(s.cond)), q > 1 ? q + ' ×' : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="line rs-line" data-col="soldrow" data-id="${esc(s.id)}"><span class="thumb">${c ? cimg(c, { lang: s.lang }) : ''}</span><span class="mid"><b>${esc(c ? cardName(c) : GI.name)}</b><span>${meta}</span><span class="rs-m">${s.paid != null ? `<span>${esc(F('payé'))}</span> <span class="num">${ownMoney(toUser(s.paid) * q)}</span>` : `<span>${esc(F('prix payé inconnu'))}</span>`}</span></span><span class="px"><b class="num">${ownMoney(toUser(soldNet(s)) * q)}</b>${g != null ? `<span class="${g > -0.005 ? 'gain' : 'loss'}" style="font-weight:600"><span class="num">${signed(toUser(g))}</span></span>` : ''}</span></button>`;
  }
  function viewSold() {
    const ventes = sesVentes();
    if (!ventes.length) return topVendre('vendues') + `<div class="pad" style="margin-top:16px"><div class="panel stack"><b>${esc(F('Aucune vente pour l’instant'))}</b><div class="sub">${esc(F('Ouvre une carte de ta collection et touche « Vendu » : CallIt! garde le prix de vente et calcule ton gain réel.'))}</div></div></div>${tabs('collection')}`;
    const m = soldSum(), list = ventes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return topVendre('vendues', vdPc(m.gain, m.base)) + vdBloc(`${esc(m.n > 1 ? F('{0} cartes vendues', m.n) : F('1 carte vendue'))} · ${esc(F('frais déduits'))}`, ownMoney(m.net),
      m.base > 0 ? `<span class="vd-g"><b class="num ${m.gain > -0.005 ? 'gain' : 'loss'}">${signed(m.gain)}</b></span>` : '',
      `${m.base > 0 ? vdLigne(esc(F('Payé')), ownMoney(m.base)) : ''}${m.noPaid ? `<div class="small">${esc(m.noPaid > 1 ? F('{0} cartes sans prix payé : elles ne comptent pas dans le gain.', m.noPaid) : F('1 carte sans prix payé : elle ne compte pas dans le gain.'))}</div>` : ''}`) + `
    <div class="list vd-liste">${list.map(soldLine).join('')}</div>
    <div class="pad" style="margin-top:16px"><div class="note">${esc(F('Touche une vente pour l’annuler : la carte revient dans ta collection.'))}</div></div>${tabs('collection')}`;
  }
  function undoSold(id) {
    const s = soldCol.find(x => x.id === id); if (!s) return;
    const c = BYKEY.get(s.key);
    ask(F('Annuler la vente de {0} ? La carte revient dans ta collection.', c ? cardName(c) : GI.name), F('Annuler la vente'), () => {
      soldCol = soldCol.filter(x => x !== s); saveSold();
      collection.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: s.key, lang: s.lang, cond: s.cond, rev: !!s.rev, grader: s.grader, grade: s.grade, qty: s.qty || 1, paid: s.paid, cur: 'EUR', date: '', note: '' });
      saveCol(); recordHistory(); toast(F('Carte remise dans ta collection')); render();
    });
  }

  /* ---------- Morceaux de page demandés par app.js ---------- */
  window.CallItCollection = {
    horsSet,
    // Portefeuille et Ma collection : ajouter une carte (recherche), scanner son album à la suite (Pokémon), ajouter un set
    tools: () => {
      const rows = hasCards() ? sellRows() : null, al = rows ? alertHtml(rows) : '';
      return `<div class="pad col-tools"><a class="btn small" href="#/recherche" data-col="addcard">${PLUS}<span>Ajouter une carte</span></a>${PKM ? `<a class="btn small" href="#/scan">${CAM}<span>${esc(F('Scanner mon album'))}</span></a>` : ''}<a class="btn small" href="#/set">${PLUS}<span>Ajouter un set</span></a>${typeof revExtra === 'function' ? revExtra('careBtn') : ''}${rows ? `<a class="btn small" href="#/revente">${TAG}<span>À revendre</span>${rows.length ? `<span class="num">(${rows.length})</span>` : ''}</a>` : ''}</div>${al ? `<div class="pad" style="padding-top:10px">${al}</div>` : ''}`;
    },
    // Accueil Marché : un prix visé vient d'être atteint
    alert: () => { const al = hasCards() ? alertHtml() : ''; return al ? `<div style="margin:10px 0 2px">${al}</div>` : ''; },
    // Fiche d'un exemplaire : « À revendre » et prix visé
    sellFields, sellSync,
    // Cartes vendues : bouton de la fiche d'un exemplaire, la fenêtre « Vendu » et le total pour l'écran Ma collection
    soldBtn: () => `<button class="btn" value="sold">${esc(F('Vendu'))}</button>`, soldOpen: openSold, soldSum: () => (sesVentes().length ? soldSum() : null),
    // Fiche d'un exemplaire : sa photo ; et partout où une image de carte est dessinée pour un exemplaire
    photoField, photo,
    // Centrage validé (Scanner ou #/centrage) : la photo du recto devient celle de l'exemplaire, s'il n'en a pas déjà une.
    // box : bords extérieurs de la carte en % de la photo redressée [gauche, droite, haut, bas].
    photoCarte: async (id, src, box) => {
      if (!PH.ok || !id || !src || PH.urls.has(id)) return false;
      const im = await loadImg(src), W = im.naturalWidth, H = im.naturalHeight;
      const [x0, x1, y0, y1] = box && box.every(v => isFinite(v)) && box[1] > box[0] && box[3] > box[2] ? box.map((v, i) => v / 100 * (i < 2 ? W : H)) : [0, W, 0, H];
      const sw = x1 - x0, sh = y1 - y0, w = Math.min(800, sw), h = w * sh / sw;
      const made = { full: await toBlob(piece(im, w, h, x0, y0, sw, sh), 0.85), thumb: await toBlob(piece(im, 360, 360 * sh / sw, x0, y0, sw, sh), 0.8) };
      await phPut(id, made); return true;
    },
    // Page d'un set (recherche filtrée) : cocher mes cartes de ce set
    setLink: si => (DB.sets[si] && !DB.sets[si].x ? `<div class="pad col-tools"><a class="btn small" href="#/set/${si}">${CHECK}<span>Cocher les cartes que j’ai</span></a></div>` : ''),
    scanAdd,
    // « Scanner une carte » avec « Ma collection » ou « Les deux » choisi : la carte reconnue à coup sûr est ajoutée seule
    // (langue lue sur la carte, état habituel, « Modifier » dans le message). Renvoie false si la carte n'est pas sûre.
    ajouteScan: st => {
      const c = st && st.sure && st.results && st.results[0]; if (!c || c.x) return false;
      if (collection.some(it => it.key === c.key)) { toast('Déjà dans ta collection'); return true; }
      const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'], read = (st.langs || []).filter(l => langs.includes(l)), u = usual(langs);
      const pref = u.lang || prefLang(c); quickAdd(c.key, !read.length || read.includes(pref) ? pref : read[0], u.cond); return true;
    },
    // Portefeuille : la courbe complète (pour les autres jeux, sans relevé quotidien : celle que l'appareil a notée)
    curve: () => (!hasCards() ? '' : !PKM ? `<div class="pad" style="margin-top:6px">${spark()}</div>` : `<div class="pad" id="col-curve" style="margin-top:16px">${curveHtml(curveNow())}</div>`),
    // Écran Ma collection : le mouvement de la valeur sur 30 jours, sinon sur toute la durée du suivi, celle de la courbe et de la fiche
    change: () => {
      if (!hasCards()) return null; const d = curveNow(); if (!d || d.none) return null;
      return d.c30 ? { label: F('Sur 30 jours'), c: d.c30 } : d.all ? { label: d.c7 ? F('Sur {0} jours', d.v.length - 1) : F('Depuis le {0}', fmtDay(d.start)), c: d.all } : null;
    },
    // Écran Ma collection sur ordinateur : les valeurs jour par jour
    data: () => { if (!hasCards()) return null; const d = curveNow(); return d && !d.none && d.v && d.v.length > 1 ? d : null; },
    // Accueil Marché : la même courbe, en petit
    spark: () => (!PKM || !hasCards() ? '' : `<div id="col-spark">${sparkHtml(curveNow()) || spark()}</div>`)
  };

  /* ---------- Actions ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-col]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const a = el.dataset.col;
    if (a === 'tick') tick(el);
    else if (a === 'open') { const m = model(SET.si), g = m && m.groups[+el.dataset.g]; if (g) { SET.open.has(g.k) ? SET.open.delete(g.k) : SET.open.add(g.k); redraw(`.ms-g[data-g="${+el.dataset.g}"]`); } }
    else if (a === 'tickall') tickAll(+el.dataset.g);
    else if (a === 'addsel') addSel();
    else if (a === 'undo') undo();
    else if (a === 'clearsel') { const m = model(SET.si); if (m) sure(m, () => { SET.sel.clear(); SET.rev.clear(); SET.last = null; redraw('#ms-bar'); }); }
    else if (a === 'rmset') rmSet();
    else if (a === 'master') master();
    else if (a === 'revtog') { e.preventDefault(); e.stopPropagation(); const k = el.dataset.key, on = !SET.rev.has(k); on ? SET.rev.add(k) : SET.rev.delete(k); SET.last = null; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); refresh(); }
    else if (a === 'allsets') { SET.all = true; const box = document.getElementById('col-sets'); if (box) box.innerHTML = setsBody(); }
    else if (a === 'zone') { SET.zone = el.dataset.v; SET.all = false; draw(); }
    else if (a === 'quick') quickAdd(el.dataset.key, el.dataset.lang, el.dataset.cond);
    else if (a === 'addcard') setTimeout(() => { const q = document.getElementById('q'); if (q) q.focus(); }, 120); // la recherche s'ouvre prête à taper le nom
    else if (a === 'edit' || a === 'sellrow') { const it = collection.find(x => x.id === el.dataset.id); if (it) openItemSheet(it.key, it.id); }
    else if (a === 'vdseg') { if (parseHash().parts[0] !== el.dataset.v) location.replace('#/' + el.dataset.v); }
    else if (a === 'sellpick') { const it = collection.find(x => x.id === el.dataset.id); if (it) { SELL.pre = it.id; openItemSheet(it.key, it.id); } } // la fiche s'ouvre avec « À revendre » coché
    else if (a === 'soldrow') undoSold(el.dataset.id);
    else if (a === 'sellall') { SELL.all = true; redraw('[data-col="sellall"]'); }
    else if (a === 'vddet') { // le détail du total se déplie sur place, sans redessiner l'écran
      SELL.det = !SELL.det; const v = el.closest('.vd-val'), d = document.getElementById('vd-det');
      if (v) v.classList.toggle('open', SELL.det); if (d) { d.classList.toggle('ouvert', SELL.det); d.inert = !SELL.det; }
      el.setAttribute('aria-expanded', SELL.det); el.setAttribute('aria-label', SELL.det ? F('Masquer le détail') : F('Voir le détail'));
    }
    else if (a === 'phdel') phRemove();
    else if (a === 'phwhole') phWhole();
    else if (a === 'phzoom') phZoom();
  });
  document.addEventListener('change', e => {
    const a = e.target.dataset && e.target.dataset.col;
    if (a === 'lang') { SET.lang = e.target.value; draw(); }           // les images passent dans la langue choisie
    else if (a === 'cond') { SET.cond = e.target.value; refresh(); }   // seule la valeur estimée change
    else if (a === 'photo') { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file) phPick(file); }
    else if (a === 'fee') { // frais de vente : un pourcentage entre 0 et 50
      const k = parseFloat(String(e.target.value).replace(/\s/g, '').replace(',', '.'));
      if (k >= 0 && k <= 50) { S.sellFee = Math.round(k * 10) / 10; saveS(); }
      redraw('[data-col="fee"]');
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'colq') return;
    SET.q = e.target.value; const box = document.getElementById('col-sets'); if (box) box.innerHTML = setsBody();
  });

  /* ---------- Branchement dans l'appli ---------- */
  const mine = () => { const r = parseHash().parts[0]; return r === 'set' || r === 'revente' || r === 'vendues'; };
  const baseRender = render;
  render = function (keepFocus) {
    if (DB && S.face) warn();
    phSweep();
    if (DB && S.face && mine()) { document.body.dataset.face = G() ? 'galerie' : 'marche'; draw(); return; }
    baseRender(keepFocus);
  };
  // Les cartes ont pu finir de charger avant ce fichier : on refait alors l'affichage
  if (DB && S.face) render();
  phStart();
})();
