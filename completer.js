/* CallIt! · Compléter un set : ce que coûtent les cartes qui manquent (30/11/2026, demande de Jérémie).
   Écran #/manque/<set> : le total à la cote CallIt!, un budget facultatif (gardé sur l'appareil, par set) qui montre
   les cartes qui rentrent dedans, les moins chères d'abord, et jusqu'où le set avance. Chaque carte ouvre la fenêtre
   « Voir les offres » de l'appli (eBay, Cardmarket). Les cartes qui rentrent dans le budget vont dans les envies d'un geste.
   Le calcul (plan) prend une simple liste de cartes : « Compléter ma page » des classeurs pourra s'en servir.
   Fichier séparé de app.js : il réutilise ses fonctions (CARDS, collection, price, eur, eurC, wish, cimg…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const SHOW = 60; // lignes affichées avant « Voir les autres »
  const hors = c => !!(window.CallItCollection && window.CallItCollection.horsSet && window.CallItCollection.horsSet(c));
  const budgets = () => load('manqueBudget', {});
  let more = false, lastSi = null;

  // Cartes du set (hors liste officielle exclue) que je n'ai pas encore, quel que soit l'exemplaire
  function missingOf(si) {
    const have = new Set();
    for (const it of collection) { const c = BYKEY.get(it.key); if (c && c.s === si) have.add(c.num); }
    const all = CARDS.filter(c => c.s === si && !c.x && !hors(c));
    return { all, missing: all.filter(c => !have.has(c.num)), have: all.length - all.filter(c => !have.has(c.num)).length };
  }

  /* Le plan : les cartes avec une cote, de la moins chère à la plus chère ; le budget (en devise de l'utilisateur)
     prend les premières tant que le total ne dépasse pas. Les cartes sans cote restent à part, jamais comptées. */
  function plan(cards, budget) {
    const priced = [], noPrice = [];
    for (const c of cards) { const p = price(c); (p > 0 ? priced : noPrice).push({ c, p, u: prixAff(p) }); } // u : le prix affiché, le total est celui de la liste
    priced.sort((a, b) => a.p - b.p || (a.c.num > b.c.num ? 1 : -1));
    const total = priced.reduce((s, x) => s + x.u, 0);
    let run = 0, fit = 0;
    if (budget > 0) for (const x of priced) { if (run + x.u > budget + 1e-9) break; run += x.u; fit++; }
    return { priced, noPrice, total, fit, spent: run };
  }
  window.CallItManque = true; // l'écran existe : Ma collection propose « Compléter le set » (collection-ecran.js)

  const line = (x, inB) => `<a class="line mq-l${inB ? ' in' : ''}" href="#/carte/${encodeURIComponent(x.c.key)}"><span class="thumb">${cimg(x.c)}</span><span class="mid"><b>${esc(cardName(x.c))}</b>${rarSymbole(x.c) ? `<span class="rs">${rarH(x.c)}${esc(x.c.num || '')}</span>` : `<span>${esc([x.c.num, RAR_FR[rar(x.c)] != null ? RAR_FR[rar(x.c)] : rar(x.c)].filter(Boolean).join(' · '))}</span>`}</span><span class="px"><b class="num">${x.p > 0 ? eurC(x.p) : '—'}</b>${cmGo(x.c)}</span></a>`;

  function view(si) {
    const st = DB.sets[si];
    if (!st || st.x) return `<div class="top">${backBtn()}</div>${impasse('Set introuvable.', [['#/collection', 'Voir ma collection']])}${tabs('collection')}`;
    if (lastSi !== si) { more = false; lastSi = si; }
    const m = missingOf(si), budget = +budgets()[si] || 0, P = plan(m.missing, budget);
    const n = m.all.length, pc = v => Math.round(v / Math.max(1, n) * 100);
    const head = `<div class="top">${backBtn()}<h1 class="title">${esc(F('Compléter le set'))}</h1></div>
    <div class="pad"><div class="between"><b style="font-size:var(--t-m)">${esc(setName(st))}</b><span class="sub">${esc(F('{0} sur {1}', m.have, n))}</span></div>
      <div class="bar" style="margin-top:8px"><span style="width:${pc(m.have)}%"></span></div></div>`;
    if (!m.missing.length) return head + `<div class="pad" style="margin-top:14px"><div class="panel"><b class="gain">${esc(F('Set complet !'))}</b></div></div>${tabs('collection')}`;
    const quick = [20, 50, 100].map(v => v * echDevise()).filter(v => v < P.total);
    const res = budget > 0
      ? (P.fit
        ? `<div class="mq-res"><span>${esc(F(P.fit > 1 ? '{0} cartes rentrent dedans' : '{0} carte rentre dedans', P.fit))} <span class="sub">(${moneyR(P.spent)})</span><br><span class="small">${esc(F('Le set passerait à {0} sur {1}.', m.have + P.fit, n))}</span></span><button class="btn small" data-mq="wish" data-si="${si}">${icon('heart', 16)} ${esc(F('Dans mes envies'))}</button></div>`
        : `<div class="mq-res small">${esc(F('Aucune carte ne rentre dans ce budget : la moins chère coûte {0}.', eurC(P.priced[0] ? P.priced[0].p : 0)))}</div>`)
      : `<div class="mq-res small">${esc(F('Les cartes qui rentrent dans ton budget, les moins chères d’abord.'))}</div>`;
    window.CallItListe = { page: location.hash, cles: () => P.priced.map(x => x.c.key) }; // d'une carte à la suivante (carte-suivante.js)
    const shown = more ? P.priced : P.priced.slice(0, Math.max(SHOW, P.fit + 5));
    const rows = shown.map((x, i) => (i === P.fit && P.fit && budget > 0 ? `<div class="mq-cut small">${esc(F('Au-delà de ton budget'))}</div>` : '') + line(x, i < P.fit)).join('');
    const rest = P.priced.length - shown.length;
    return head + `
    <div class="pad" style="padding-top:14px"><div class="panel stack" style="gap:6px">
      <div class="between"><span>${esc(F(m.missing.length > 1 ? 'Il te manque {0} cartes' : 'Il te manque {0} carte', m.missing.length))}</span><b class="num" style="font-size:var(--t-l)">${P.priced.length ? moneyR(P.total) : '—'}</b></div>
      <div class="small">${esc(F('À la cote CallIt! du jour, sans les frais d’envoi.'))}${P.noPrice.length ? ' ' + esc(F(P.noPrice.length > 1 ? '{0} cartes sans cote ne sont pas comptées.' : 'Une carte sans cote n’est pas comptée.', P.noPrice.length)) : ''}</div></div></div>
    <div class="pad" style="padding-top:10px"><div class="panel stack" style="gap:10px">
      <div class="mq-bud"><label for="mq-b"><b>${esc(F('Mon budget'))}</b></label><span class="mq-in"><input id="mq-b" type="number" inputmode="decimal" min="0" step="1" placeholder="0" value="${budget || ''}" data-si="${si}"><span>${esc(curSym())}</span>${budget ? `<button type="button" class="mq-x" data-mq="b" data-v="0" data-si="${si}" aria-label="${esc(F('Effacer le budget'))}">×</button>` : ''}</span>
        <span class="chips mq-q">${quick.map(v => `<button type="button" class="chip${budget === v ? ' on' : ''}" data-mq="b" data-v="${v}" data-si="${si}">${moneyR(v)}</button>`).join('')}</span></div>
      ${res}</div></div>
    ${rows ? `<div class="sect between"><h2 class="h2">${esc(F('Les moins chères d’abord'))}</h2><span class="sub">${esc(F('eBay · Cardmarket'))}</span></div>
    <div class="list">${rows}</div>` : ''}
    ${rest > 0 ? `<div class="pad" style="margin-top:12px"><button class="btn" data-mq="more">${esc(F('Voir les {0} autres', rest))}</button></div>` : ''}
    ${P.noPrice.length ? `<div class="sect"><h2 class="h2">${esc(F('Sans cote'))}</h2></div><div class="list">${P.noPrice.map(x => line(x, false)).join('')}</div>` : ''}
    <div class="pad" style="margin-top:14px"><div class="note">${esc(F('Cote CallIt! d’une carte en bon état, toutes langues. Le prix réel dépend de l’état, de la langue et du vendeur. « Offres » ouvre eBay (lien partenaire) ou Cardmarket (sans commission).'))}</div></div>${tabs('collection')}`;
  }

  function setBudget(si, v) {
    const b = budgets(); v = Math.max(0, Math.round(+v || 0));
    if (v) b[si] = v; else delete b[si];
    save('manqueBudget', b);
  }
  function addWish(si) {
    const st = DB.sets[si], P = plan(missingOf(si).missing, +budgets()[si] || 0);
    const name = setName(st);
    let f = wish.folders.find(x => x.name === name); if (!f) { f = { id: 'f' + Date.now().toString(36), name }; wish.folders.push(f); }
    let n = 0;
    for (const x of P.priced.slice(0, P.fit)) if (!wished(x.c.key)) { wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key: x.c.key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) }); n++; }
    saveWish(); toast(n ? F(n > 1 ? '{0} cartes ajoutées au dossier « {1} »' : '{0} carte ajoutée au dossier « {1} »', n, name) : F('Déjà dans tes envies'));
  }

  const here = () => parseHash().parts[0] === 'manque';
  const siOf = () => { const v = parseHash().parts[1]; return /^\d+$/.test(v || '') ? +v : -1; };
  function draw() {
    const si = siOf(); app.innerHTML = view(si);
    document.title = tr('Compléter le set') + ' · CallIt!';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mq]'); if (!b || !here()) return;
    e.preventDefault(); const si = +b.dataset.si;
    if (b.dataset.mq === 'b') { setBudget(si, b.dataset.v); draw(); }
    else if (b.dataset.mq === 'wish') addWish(si);
    else if (b.dataset.mq === 'more') { more = true; const y = window.scrollY; draw(); window.scrollTo(0, y); }
  });
  // Autre monnaie choisie dans les réglages : les budgets suivent (avant le 24/12/2026, 30 € devenaient 30 $)
  window.addEventListener('callit:monnaie', e => {
    const b = budgets(); for (const si in b) b[si] = Math.max(1, Math.round(saisi(+b[si] || 0, e.detail.avant)));
    save('manqueBudget', b);
  });
  // Le budget se met à jour en tapant ; seul le bas de page change, le champ garde le clavier
  let tIn = null;
  document.addEventListener('input', e => {
    if (e.target.id !== 'mq-b' || !here()) return;
    clearTimeout(tIn); const el = e.target, si = +el.dataset.si;
    tIn = setTimeout(() => { setBudget(si, el.value); const pos = el.selectionStart; draw(); const n = document.getElementById('mq-b'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* champ nombre */ } } }, 350);
  });

  const baseRender = render;
  render = function (keepFocus) {
    if (DB && S.face && here()) { document.body.dataset.face = G() ? 'galerie' : 'marche'; draw(); return; }
    baseRender(keepFocus);
  };
  if (DB && S.face && here()) render();
})();
