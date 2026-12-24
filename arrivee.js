/* CallIt! · Arrivée vers Ma collection (14/12/2026, demande de Jérémie : « il faut guider un nouvel utilisateur vers sa collection, effet waouh »).
   Maquettes validées : apercus/arrivee-collection/.
   1. Ma collection vide : « Tu les as peut-être » (un toucher sur + ajoute la carte) et « Ajoute un set d'un coup ».
   2. Dernier écran de la première ouverture : « Ta collection est déjà dans une autre appli ? » → l'import, ou « Me le rappeler plus tard »
      (jamais bloquant : « Passer » reste en haut). Le rappel s'affiche ensuite dans Ma collection (Transférer, Plus tard = 3 jours, × = plus jamais).
   3. Juste après un import : « Tes plus belles cartes » (les 3 plus chères, en éventail) avec « Mesurer » vers le scanner.
   Rien ne quitte l'appareil : clés locales arrRappel et arrHits. */
(() => {
  'use strict';
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  const etape = n => { if (window.CallItEtape) CallItEtape(n); }; // compté dans GoatCounter
  const APPS = ['Collectr', 'Dex', 'PriceCharting', 'Cardmarket', 'TCGplayer', 'ManaBox'];
  const auj = () => new Date().toISOString().slice(0, 10);
  const prix = c => (typeof price === 'function' ? price(c) || 0 : 0);

  /* ---------- 1. Ma collection vide ---------- */
  function setsRecents(n) {
    if (typeof DB === 'undefined' || !DB || !DB.sets) return [];
    const j = auj();
    return DB.sets.map((st, i) => [st, i]).filter(([st]) => !st.x && st.date && st.date <= j && st.count >= 20)
      .sort((a, b) => b[0].date.localeCompare(a[0].date)).slice(0, n);
  }
  // Les cartes qu'on a le plus de chances d'avoir : celles de ses Pokémon préférés, sinon les plus cotées des derniers sets (entre 2 et 150 €)
  function propositions() {
    if (typeof CARDS === 'undefined' || !CARDS.length) return [];
    const ok = c => !c.x && (typeof hasImg !== 'function' || hasImg(c)) && (typeof isHidden !== 'function' || !isHidden(c));
    const f = typeof load === 'function' ? load('favs', {}) : {};
    const dex = new Set((Array.isArray(f.pkm) ? f.pkm : []).filter(x => x && x.t === 'dex').map(x => String(x.v)));
    let l = [];
    // « Belles illustrations » choisi (façon de collectionner) : les illustrations rares des derniers sets d'abord
    if (aime('illus') && typeof AR_SIR !== 'undefined') { const idx = new Set(setsRecents(4).map(x => x[1])); l = CARDS.filter(c => idx.has(c.s) && ok(c) && AR_SIR.has(rar(c)) && prix(c) >= 2 && prix(c) <= 300).sort((a, b) => prix(b) - prix(a)).slice(0, 10); }
    if (dex.size && l.length < 6) l = l.concat(CARDS.filter(c => c.dex != null && dex.has(String(c.dex)) && ok(c) && prix(c) >= 1).filter(c => !l.includes(c)).sort((a, b) => (b.set.date || '').localeCompare(a.set.date || '') || prix(b) - prix(a)).slice(0, 10 - l.length));
    if (l.length < 6) {
      const idx = new Set(setsRecents(3).map(x => x[1]));
      l = l.concat(CARDS.filter(c => idx.has(c.s) && ok(c) && prix(c) >= 2 && prix(c) <= 150 && !l.includes(c)).sort((a, b) => prix(b) - prix(a)).slice(0, 10 - l.length));
    }
    return l;
  }
  const deja = key => typeof collection !== 'undefined' && collection.some(it => it.key === key);
  function logoSet(st) {
    if (typeof PKM === 'undefined' || !PKM || !st.serie || st.reg !== 'en') return '';
    const lg = ['fr', 'de', 'es', 'it'].includes(typeof UI === 'string' ? UI : '') ? UI : 'en';
    const u = l => `https://assets.tcgdex.net/${l}/${encodeURIComponent(st.serie)}/${encodeURIComponent(st.id)}/logo.png`;
    return `<img class="arr-logo" src="${u(lg)}" alt="" loading="lazy"${lg !== 'en' ? ` data-alt="${u('en')}"` : ''}>`;
  }
  function vide() {
    const l = propositions(), sets = setsRecents(6), mes = blocSets();
    const rail = l.length < 4 ? '' : `<section class="arr-sec"><h2 class="arr-h">${esc(T('Tu les as peut-être'))}</h2><div class="arr-rail">${l.map(c => {
      const a = deja(c.key);
      return `<div class="arr-c"><a href="#/carte/${encodeURIComponent(c.key)}" class="arr-im">${cimg(c)}</a><button type="button" class="arr-plus${a ? ' ok' : ''}" data-arr-ajout="${esc(c.key)}" aria-label="${esc(T('Ajouter à ma collection'))}"${a ? ' disabled' : ''}>${a ? icon('check', 15) : '+'}</button><b>${esc(cardName(c))}</b><span class="small">${eurC(prix(c))}</span></div>`;
    }).join('')}</div></section>`;
    const blocAjout = sets.length < 2 ? '' : `<section class="arr-sec"><div class="arr-hl"><h2 class="arr-h">${esc(T('Ajoute un set d’un coup'))}</h2><a class="linkbtn" href="#/recherche">${esc(T('Tous les sets'))}</a></div><div class="arr-sets">${sets.map(([st, i]) =>
      `<a class="arr-s" href="#/set/${i}">${logoSet(st)}<b>${esc(setName(st))}</b><span class="small">${esc(T('{0} cartes', st.count))}</span></a>`).join('')}</div></section>`;
    return (mes ? `<div class="pad">${mes}</div>` : '') + rail + blocAjout;
  }
  // + : la carte entre dans la collection sans quitter l'écran (le bouton devient ✓)
  function ajoute(b) {
    const key = b.dataset.arrAjout, c = typeof BYKEY !== 'undefined' && BYKEY.get(key); if (!c || deja(key)) return;
    collection.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key, lang: typeof prefLang === 'function' ? prefLang(c) : 'en', cond: 'NM', rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: auj(), note: '' });
    saveCol(); if (typeof recordHistory === 'function') recordHistory();
    b.classList.add('ok'); b.disabled = true; b.innerHTML = icon('check', 15);
    toast(T('Ajoutée à ta collection')); etape('parcours/arrivee-plus');
  }

  /* ---------- 2. Première ouverture + rappel ---------- */
  let choixApp = '';
  function etapeIntro() {
    return `<h1 class="in-h">${esc(T('Ta collection est déjà dans une autre appli ?')).replace(/ ([?!:])/g, '&nbsp;$1')}</h1>
      <p class="in-sub">${esc(T('Fais-la venir ici en une minute.'))}</p>
      <div class="in-jeux arr-apps">${APPS.map(a => `<button type="button" class="in-jeu${choixApp === a ? ' on' : ''}" data-arr-app="${esc(a)}"><span class="in-coche">${icon('check', 12)}</span>${esc(a)}</button>`).join('')}
      <button type="button" class="in-jeu arr-large${choixApp === 'tableur' ? ' on' : ''}" data-arr-app="tableur"><span class="in-coche">${icon('check', 12)}</span>${esc(T('Un tableur Excel ou CSV'))}</button></div>`;
  }
  function boutonsIntro() {
    return `<button class="btn primary in-btn" data-act="wdone" data-arr-go="importer">${esc(T('Transférer ma collection'))}</button>
      <button type="button" class="in-plus-tard" data-act="wdone" data-arr-go="plus-tard">${esc(T('Me le rappeler plus tard'))}</button>`;
  }
  const rappelEtat = () => (typeof load === 'function' ? load('arrRappel', null) : null);
  function rappel() {
    const r = rappelEtat(); if (!r || r.ferme || (r.snooze || 0) > Date.now() || (typeof collection !== 'undefined' && collection.length >= 20)) return '';
    const nom = r.app && r.app !== 'tableur' ? r.app : '';
    return `<div class="pad"><div class="arr-rap"><span class="arr-rap-ic">${icon('download', 20)}</span><div class="grow"><b>${esc(nom ? T('Ta collection {0} t’attend', nom) : T('Ta collection t’attend'))}</b>
      <div class="arr-rap-l"><a class="btn primary small" href="#/importer" data-arr-rap="go">${esc(T('Transférer'))}</a><button type="button" class="linkbtn" data-arr-rap="tard">${esc(T('Plus tard'))}</button></div></div>
      <button type="button" class="iconbtn arr-rap-x" data-arr-rap="non" aria-label="${esc(T('Fermer'))}"><span aria-hidden="true">×</span></button></div></div>`;
  }

  /* ---------- 3. Après un import : les plus belles cartes ---------- */
  const cleImports = () => 'callit-imports' + (typeof GAME === 'string' && GAME !== 'pkm' ? '-' + GAME : '');
  let depuisImport = false;
  function hits() {
    let l; try { l = JSON.parse(localStorage.getItem(cleImports()) || '[]'); } catch (e) { return; }
    const im = Array.isArray(l) && l[0]; if (!im || !im.id) return;
    const vus = load('arrHits', []); if (vus.includes(im.id)) return;
    save('arrHits', vus.concat(im.id).slice(-30));
    // La valeur de chaque exemplaire (langue, état, prix d'une carte gradée), comme à l'écran d'import et dans Ma collection (24/12/2026)
    const vals = new Map(); for (const it of collection) if (it.imp === im.id) { const c = BYKEY.get(it.key), o = c && ownValue(it, c), u = o ? o.u : 0; if (u > 0 && u > (vals.get(c) || 0)) vals.set(c, u); }
    const top = [...vals].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (top.length < 3 || top[0][1] < toUser(20)) return;
    ouvrirHits(top.map(x => x[0]), vals);
  }
  function ouvrirHits(top, vals) {
    const d = document.createElement('div'); d.className = 'arr-hits'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    const ordre = [top[1], top[0], top[2]];
    d.innerHTML = `<div class="in-fond" aria-hidden="true"></div><div class="arr-hits-in">
      <div class="arr-fan">${ordre.map((c, k) => `<span class="arr-f arr-f${k}">${cimg(c)}</span>`).join('')}</div>
      <h2 class="in-h">${esc(T('Tes plus belles cartes'))}</h2>
      <div class="in-liste">${top.map(c => `<a class="in-li arr-li" href="#/scanner?carte=${encodeURIComponent(c.key)}" data-arr-hit="1"><div class="grow"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span></div><span class="arr-px">${moneyR(vals.get(c), userCur())}</span></a>`).join('')}</div>
      <div class="in-bas"><a class="btn primary in-btn" href="#/scanner?carte=${encodeURIComponent(top[0].key)}" data-arr-hit="1">${esc(T('Mesurer leur centrage'))}</a><button type="button" class="in-plus-tard" data-arr-hit="0">${esc(T('Plus tard'))}</button></div></div>`;
    document.body.appendChild(d); document.documentElement.classList.add('arr-bloque');
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('arr-on')));
    etape('parcours/arrivee-hits');
  }
  function fermerHits() { const d = document.querySelector('.arr-hits'); if (!d) return; d.classList.remove('arr-on'); document.documentElement.classList.remove('arr-bloque'); setTimeout(() => d.remove(), 380); }


  /* ---------- 4. Façon de collectionner (15/12/2026, idée de Jérémie : « est-ce qu'il fait des mastersets etc. ») ----------
     Maquette validée : apercus/arrivee-collection/facon-de-collectionner/. À la première ouverture de Ma collection, une fenêtre
     « Tu collectionnes comment ? » (plusieurs choix, « Plus tard » = 3 jours). Mastersets ou sets complets : « Quels sets ? »
     (15 derniers sets + recherche, plusieurs choix) puis un bloc « Mes mastersets » dans Ma collection. Un Pokémon : ses préférés,
     donc son compteur. Belles illustrations : les AR/SIR d'abord dans « Tu les as peut-être ». Pour jouer : « Mes decks ».
     Gardé sur l'appareil (clé facon, par jeu), montré sur le profil (ligne « Collectionne »). */
  const CLE = () => 'facon' + (typeof GAME === 'string' && GAME !== 'pkm' ? '-' + GAME : '');
  const facon = () => (typeof load === 'function' ? load(CLE(), null) : null);
  const aime = k => { const f = facon(); return !!(f && Array.isArray(f.ch) && f.ch.includes(k)); };
  const CHOIX = () => [['master', 'Mastersets'], ['sets', 'Sets complets'], ...(typeof PKM !== 'undefined' && PKM ? [['pkm', 'Un Pokémon']] : []), ['illus', 'Belles illustrations'], ['grad', 'Cartes gradées'], ['scel', 'Scellé'], ['jeu', 'Pour jouer'], ['tout', 'Un peu de tout']];
  const COCHE = '<i class="fa-o" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><path d="M5 12l5 5 9-10"/></svg></i>';
  const cleSet = st => st.reg + ':' + st.id;
  const idxSet = k => (typeof DB !== 'undefined' && DB && DB.sets ? DB.sets.findIndex(st => cleSet(st) === k) : -1);
  const tous = () => DB.sets.map((st, i) => [st, i]).filter(([st]) => !st.x && st.count >= 6 && (typeof PKM === 'undefined' || !PKM || st.reg === 'en'));
  // La carte phare d'un set : à la place du logo quand il n'existe pas (Règne Delta, Collection Classique 30ᵉ…)
  const phare = i => CARDS.filter(c => c.s === i && !c.x && (typeof hasImg !== 'function' || hasImg(c))).sort((a, b) => prix(b) - prix(a))[0];
  function visuel(st, i) {
    const lg = logoSet(st).replace('class="arr-logo"', 'class="fa-logo"').replace(/ data-alt="[^"]*"/, ''), c = phare(i);
    const k = c ? cimg(c) : '';
    return `<span class="fa-lz">${lg ? lg + `<span class="fa-k" hidden>${k}</span>` : `<span class="fa-k">${k}</span>`}</span>`;
  }
  // logo absent : on montre la carte phare (pas d'onerror écrit dans la page : refusé par la politique de sécurité du site)
  document.addEventListener('error', e => { const im = e.target; if (!im || !im.classList || !im.classList.contains('fa-logo')) return; const k = im.parentNode.querySelector('.fa-k'); if (k) k.hidden = false; im.remove(); }, true);
  // « Ajoute un set d'un coup » : même secours, la petite carte phare à la place du logo introuvable (24/12/2026, image cassée)
  function sansLogo(im) {
    const a = im.closest('.arr-s'), m = a && /#\/set\/(\d+)/.exec(a.getAttribute('href') || ''), c = m ? phare(+m[1]) : null;
    if (!c) return im.remove();
    const k = document.createElement('span'); k.className = 'arr-phare'; k.innerHTML = cimg(c); im.replaceWith(k);
  }
  function avancee(i, master) {
    const hors = (window.CallItCollection && window.CallItCollection.horsSet) || (() => false);
    const all = CARDS.filter(c => c.s === i && !c.x && !hors(c)), have = new Set(), haveM = new Set();
    for (const it of collection) { const c = BYKEY.get(it.key); if (!c || c.s !== i || c.x || hors(c)) continue; have.add(c.num); haveM.add(c.num + (it.rev && quoteHolo(c) ? '|r' : '|n')); }
    const rev = master && typeof PKM !== 'undefined' && PKM ? all.filter(c => quoteHolo(c)).length : 0;
    return rev ? { n: haveM.size, t: all.length + rev, rev: true } : { n: have.size, t: Math.max(all.length, DB.sets[i].count || 0) };
  }
  // Bloc « Mes mastersets » / « Mes sets » de Ma collection
  function blocSets() {
    const f = facon(); if (!f || !Array.isArray(f.sets) || !f.sets.length || typeof DB === 'undefined' || !DB) return '';
    const master = f.ch.includes('master');
    const ls = f.sets.map(idxSet).filter(i => i >= 0); if (!ls.length) return '';
    return `<section class="fa-mes"><div class="fa-mes-h"><h2 class="arr-h">${esc(T(master ? 'Mes mastersets' : 'Mes sets'))}</h2><button type="button" class="linkbtn" data-fa="modifier">${esc(T('Modifier'))}</button></div>${ls.map(i => {
      const st = DB.sets[i], a = avancee(i, master), pc = Math.min(100, Math.round(a.n / Math.max(1, a.t) * 100));
      return `<div class="fa-r"><div class="fa-r-h">${visuel(st, i)}<b>${esc(setName(st))}</b></div><div class="ce-bar${a.rev ? ' m' : ''}"><i style="width:${a.n ? Math.max(3, pc) : 0}%"></i></div>
        <div class="ce-bl"><span>${esc(T(a.rev ? '{0} sur {1}, reverses comprises' : '{0} sur {1}', a.n.toLocaleString(LOCALE), a.t.toLocaleString(LOCALE)))}</span>${a.n >= a.t ? `<b class="gain">${esc(T('Complet !'))}</b>` : `<a href="#/set/${i}">${esc(T('Cocher mes cartes'))} ›</a>`}</div></div>`;
    }).join('')}</section>`;
  }
  // La fenêtre : étape 1 (comment) puis, pour les sets, étape 2 (lesquels)
  let F1 = null;
  function fenetre(etape2) {
    if (document.querySelector('dialog.fa-sheet')) return;
    const f = facon() || {}; let ch = new Set(f.ch || []), sets = new Set(f.sets || []), q = '';
    const d = document.createElement('dialog'); d.className = 'sheet fa-sheet'; d.setAttribute('aria-label', T('Tu collectionnes comment ?'));
    const un1 = () => `<form class="sheet-in" method="dialog"><h2 class="fa-t">${esc(T('Tu collectionnes comment ?')).replace(/ ([?!:])/g, '&nbsp;$1')}</h2><div class="fa-sub">${esc(T('Un ou plusieurs.'))}</div>
      <div class="fa-ch" role="group">${CHOIX().map(([k, l]) => `<button type="button" class="chip fa-c${ch.has(k) ? ' on' : ''}" data-fa="ch" data-v="${k}" aria-pressed="${ch.has(k)}">${COCHE}${esc(T(l))}</button>`).join('')}</div>
      <div class="fa-bas"><button type="button" class="btn primary" data-fa="ok1">${esc(T('Valider'))}</button><button type="button" class="linkbtn" data-fa="tard">${esc(T('Plus tard'))}</button></div></form>`;
    const liste = () => {
      const t = typeof norm === 'function' ? norm(q.trim()) : q.trim().toLowerCase();
      let l = tous();
      if (t) l = l.filter(([st]) => Object.values(st.name || {}).concat(st.id).some(n => (typeof norm === 'function' ? norm(String(n)) : String(n).toLowerCase()).includes(t)));
      else { const j = auj(); l = l.filter(([st]) => st.date && st.date <= j && st.count >= 20).sort((a, b) => b[0].date.localeCompare(a[0].date)); }
      l = l.slice(0, 15);
      const deja = new Set(l.map(x => x[1])), choisis = [...sets].map(idxSet).filter(i => i >= 0 && !deja.has(i)).map(i => [DB.sets[i], i]);
      l = choisis.concat(l);
      return l.length ? l.map(([st, i]) => { const on = sets.has(cleSet(st)); return `<button type="button" class="fa-s${on ? ' on' : ''}" data-fa="set" data-v="${esc(cleSet(st))}" aria-pressed="${on}">${on ? COCHE : ''}${visuel(st, i)}<b>${esc(setName(st))}</b><span>${esc(T('{0} cartes', st.count))}</span></button>`; }).join('')
        : `<div class="fa-vide small">${esc(T('Aucun set ne correspond.'))}</div>`;
    };
    const un2 = () => `<form class="sheet-in" method="dialog"><h2 class="fa-t">${esc(T(ch.has('master') ? 'Quels mastersets ?' : 'Quels sets ?')).replace(/ ([?!:])/g, '&nbsp;$1')}</h2><div class="fa-sub">${esc(T('Un ou plusieurs.'))}</div>
      <input class="search fa-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(T('Chercher un set…'))}" aria-label="${esc(T('Chercher un set'))}" value="${esc(q)}">
      <div class="fa-sets">${liste()}</div>
      <div class="fa-bas"><button type="button" class="btn primary" data-fa="ok2">${esc(T('Valider'))}</button><button type="button" class="linkbtn" data-fa="retour">${esc(T('Retour'))}</button></div></form>`;
    let page = etape2 ? 2 : 1;
    const dessine = () => { d.innerHTML = page === 1 ? un1() : un2(); };
    const fin = () => {
      const avant = facon();
      save(CLE(), { ch: [...ch], sets: ch.has('master') || ch.has('sets') ? [...sets].slice(0, 12) : [], t: Date.now() });
      etape('parcours/facon-' + ([...ch].join('-') || 'rien'));
      if (ch.has('jeu') && !(avant && avant.ch && avant.ch.includes('jeu')) && typeof S === 'object') { S.joue = true; saveS(); }
      d.close();
      const f = load('favs', {}) || {};
      if (ch.has('pkm') && !(Array.isArray(f.pkm) && f.pkm.some(x => x && x.t === 'dex'))) location.hash = '#/preferes';
      else render();
    };
    d.addEventListener('click', e => {
      if (e.target === d) { d.close(); return; }
      const b = e.target.closest('[data-fa]'); if (!b) return; e.preventDefault();
      const a = b.dataset.fa;
      if (a === 'ch') { const k = b.dataset.v; ch.has(k) ? ch.delete(k) : ch.add(k); if (k === 'tout' && ch.has('tout')) ch = new Set(['tout']); else if (k !== 'tout') ch.delete('tout'); dessine(); }
      else if (a === 'tard') { save('faconTard', Date.now() + 3 * 864e5); etape('parcours/facon-plus-tard'); d.close(); }
      else if (a === 'ok1') { if ((ch.has('master') || ch.has('sets'))) { page = 2; dessine(); } else fin(); }
      else if (a === 'set') { const k = b.dataset.v; sets.has(k) ? sets.delete(k) : sets.add(k); const g = d.querySelector('.fa-sets'), y = g.scrollTop; g.innerHTML = liste(); g.scrollTop = y; }
      else if (a === 'retour') { page = 1; dessine(); }
      else if (a === 'ok2') fin();
    });
    d.addEventListener('input', e => { if (!e.target.classList.contains('fa-q')) return; q = e.target.value; d.querySelector('.fa-sets').innerHTML = liste(); });
    d.addEventListener('close', () => { d.remove(); document.documentElement.classList.remove('arr-bloque'); });
    dessine(); document.body.appendChild(d); d.showModal(); const b0 = d.querySelector('[data-fa]'); if (b0) b0.blur();
    if (!etape2) etape('parcours/facon-question');
  }
  // Première ouverture de Ma collection (ou retour après « Plus tard ») : la question, une seule fois
  function peutDemander() {
    if (!/^#\/collection\/?$/.test(location.hash) || typeof DB === 'undefined' || !DB || !DB.sets || typeof CARDS === 'undefined' || !CARDS.length) return false;
    // Plus de fenêtre qui s'ouvre toute seule (17/12/2026, test avec 6 profils) : la question est une ligne en bas de Ma collection, dès 10 cartes (ligneFacon)
    return false;
  }
  let minuteur = 0;
  function guetter(n = 0) { clearTimeout(minuteur); minuteur = setTimeout(() => { if (peutDemander()) fenetre(false); else if (n < 12 && /^#\/collection\/?$/.test(location.hash) && !facon()) guetter(n + 1); }, n ? 1000 : 900); }
  window.addEventListener('hashchange', () => guetter());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => guetter()); else guetter();
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-fa="modifier"]'); if (b && !b.closest('dialog')) { e.preventDefault(); fenetre(true); } });
  // Pour le profil (social.js) et les idées de classeurs (classeurs.js)
  const resume = () => { const f = facon(); if (!f || !Array.isArray(f.ch)) return []; const m = new Map(CHOIX()); return f.ch.filter(k => m.has(k) && k !== 'tout').map(k => T(m.get(k))); };

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-arr-ajout],[data-arr-app],[data-arr-go],[data-arr-rap],[data-arr-hit]'); if (!t) return;
    if (t.dataset.arrAjout) { e.preventDefault(); ajoute(t); return; }
    if (t.dataset.arrApp) { choixApp = choixApp === t.dataset.arrApp ? '' : t.dataset.arrApp; document.querySelectorAll('[data-arr-app]').forEach(b => b.classList.toggle('on', b.dataset.arrApp === choixApp)); return; }
    if (t.dataset.arrGo) { // avant le « wdone » d'app.js : la page demandée est gardée après la bienvenue
      if (t.dataset.arrGo === 'importer') { etape('parcours/arrivee-transferer'); location.hash = '#/importer'; }
      else { save('arrRappel', { app: choixApp, t: Date.now() }); etape('parcours/arrivee-plus-tard'); }
      return;
    }
    if (t.dataset.arrRap) {
      const r = rappelEtat() || {};
      if (t.dataset.arrRap === 'tard') { r.snooze = Date.now() + 3 * 864e5; save('arrRappel', r); }
      else if (t.dataset.arrRap === 'non') { r.ferme = true; save('arrRappel', r); }
      else { r.ferme = true; save('arrRappel', r); etape('parcours/arrivee-rappel-transferer'); return; }
      const bloc = t.closest('.pad'); if (bloc) { bloc.classList.add('arr-sort'); setTimeout(() => bloc.remove(), 220); }
      return;
    }
    if (t.dataset.arrHit != null) { if (t.dataset.arrHit === '1') etape('parcours/arrivee-hits-mesurer'); fermerHits(); }
  }, true);
  // Retour de l'import (#/importer → collection ou classeurs) : les plus belles cartes, une seule fois par import
  window.addEventListener('hashchange', e => {
    const de = String(e.oldURL || '').split('#')[1] || '', vers = location.hash;
    if (/^\/importer/.test(de) && /^#\/(collection|classeurs)/.test(vers)) depuisImport = true;
    if (depuisImport) { depuisImport = false; setTimeout(() => { try { hits(); } catch (er) { /* jamais bloquant */ } }, 500); }
    if (!/^#\/(collection|classeurs)/.test(vers)) fermerHits();
  });

  function ligneFacon() {
    if (facon() || typeof collection === 'undefined' || collection.length < 10) return '';
    return `<div class="pad small fa-ligne">${esc(T('Tu collectionnes comment ?'))} <button type="button" class="linkbtn" data-fa="repondre">${esc(T('Répondre'))}</button></div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-fa="repondre"]'); if (b && !b.closest('dialog')) { e.preventDefault(); fenetre(false); } });
  window.CallItArrivee = { vide, sansLogo, rappel, etapeIntro, boutonsIntro, blocSets, aime, resume, ligneFacon };
})();
