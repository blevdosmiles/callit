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
    if (dex.size) l = CARDS.filter(c => c.dex != null && dex.has(String(c.dex)) && ok(c) && prix(c) >= 1).sort((a, b) => (b.set.date || '').localeCompare(a.set.date || '') || prix(b) - prix(a)).slice(0, 10);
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
    return `<img class="arr-logo" src="${u(lg)}" alt="" loading="lazy"${lg !== 'en' ? ` onerror="this.onerror=null;this.src='${u('en')}'"` : ''}>`;
  }
  function vide() {
    const l = propositions(), sets = setsRecents(6);
    const rail = l.length < 4 ? '' : `<section class="arr-sec"><h2 class="arr-h">${esc(T('Tu les as peut-être'))}</h2><div class="arr-rail">${l.map(c => {
      const a = deja(c.key);
      return `<div class="arr-c"><a href="#/carte/${encodeURIComponent(c.key)}" class="arr-im">${cimg(c)}</a><button type="button" class="arr-plus${a ? ' ok' : ''}" data-arr-ajout="${esc(c.key)}" aria-label="${esc(T('Ajouter à ma collection'))}"${a ? ' disabled' : ''}>${a ? icon('check', 15) : '+'}</button><b>${esc(cardName(c))}</b><span class="small">${eurC(prix(c))}</span></div>`;
    }).join('')}</div></section>`;
    const blocSets = sets.length < 2 ? '' : `<section class="arr-sec"><div class="arr-hl"><h2 class="arr-h">${esc(T('Ajoute un set d’un coup'))}</h2><a class="linkbtn" href="#/recherche">${esc(T('Tous les sets'))}</a></div><div class="arr-sets">${sets.map(([st, i]) =>
      `<a class="arr-s" href="#/set/${i}">${logoSet(st)}<b>${esc(setName(st))}</b><span class="small">${esc(T('{0} cartes', st.count))}</span></a>`).join('')}</div></section>`;
    return rail + blocSets;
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
    const xs = collection.filter(it => it.imp === im.id).map(it => BYKEY.get(it.key)).filter(Boolean);
    const top = [...new Map(xs.map(c => [c.key, c])).values()].filter(c => prix(c) > 0).sort((a, b) => prix(b) - prix(a)).slice(0, 3);
    if (top.length < 3 || prix(top[0]) < 20) return;
    ouvrirHits(top);
  }
  function ouvrirHits(top) {
    const d = document.createElement('div'); d.className = 'arr-hits'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    const ordre = [top[1], top[0], top[2]];
    d.innerHTML = `<div class="in-fond" aria-hidden="true"></div><div class="arr-hits-in">
      <div class="arr-fan">${ordre.map((c, k) => `<span class="arr-f arr-f${k}">${cimg(c)}</span>`).join('')}</div>
      <h2 class="in-h">${esc(T('Tes plus belles cartes'))}</h2>
      <div class="in-liste">${top.map(c => `<a class="in-li arr-li" href="#/scanner?carte=${encodeURIComponent(c.key)}" data-arr-hit="1"><div class="grow"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numLabel(c))}</span></div><span class="arr-px">${eurC(prix(c))}</span></a>`).join('')}</div>
      <div class="in-bas"><a class="btn primary in-btn" href="#/scanner?carte=${encodeURIComponent(top[0].key)}" data-arr-hit="1">${esc(T('Mesurer leur centrage'))}</a><button type="button" class="in-plus-tard" data-arr-hit="0">${esc(T('Plus tard'))}</button></div></div>`;
    document.body.appendChild(d); document.documentElement.classList.add('arr-bloque');
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('arr-on')));
    etape('parcours/arrivee-hits');
  }
  function fermerHits() { const d = document.querySelector('.arr-hits'); if (!d) return; d.classList.remove('arr-on'); document.documentElement.classList.remove('arr-bloque'); setTimeout(() => d.remove(), 380); }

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

  window.CallItArrivee = { vide, rappel, etapeIntro, boutonsIntro };
})();
