/* CallIt! · Écran « Ma collection » (et « Portefeuille » dans le visage Marché), refait après la revue du 27/11/2026.
   En haut : la valeur de la collection, son mouvement sur 30 jours et la plus-value. Puis : les jeux où j'ai des cartes,
   mes cartes / mes envies, chercher, trier, filtrer, ajouter (une carte, un album scanné, un set), ranger (sets, illustrateurs,
   Pokémon, langues). Rangé par sets : l'avancement du set et du master set, et ce que coûtent les cartes qui manquent.
   Les cartes s'affichent par paquets de 48 : la suite arrive quand on descend (2 000 cartes ne bloquent plus l'écran).
   Fichier séparé de app.js : chargé après collection.js, il fournit l'écran par window.CallItColScreen.
   Sans ce fichier, app.js garde son ancien écran. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const PAGE = 48;
  const SVG = (d, s = 18, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    plus: SVG('<path d="M12 5v14M5 12h14"/>', 16, 2.4),
    cam: SVG('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 16),
    grid: SVG('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 18),
    list: SVG('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>', 18),
    more: SVG('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', 20, 2.2),
    filt: SVG('<path d="M4 6h16M7 12h10M10 18h4"/>', 16, 2.2),
    sort: SVG('<path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3"/>', 16, 2),
    search: SVG('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', 18),
    x: SVG('<path d="M6 6l12 12M18 6L6 18"/>', 16, 2.2),
    chev: SVG('<path d="M9 6l6 6-6 6"/>', 16, 2.2),
    down: SVG('<path d="M6 9l6 6 6-6"/>', 18, 2.2)
  };

  /* ---------- Réglages de l'écran (gardés sur l'appareil) ---------- */
  const SORTS = [['valeur', 'Valeur'], ['recent', 'Récentes'], ['nom', 'Nom'], ['numero', 'Numéro']];
  const kept = load('colScreen', {}) || {};
  const V = {
    q: '',
    sort: SORTS.some(s => s[0] === kept.sort) ? kept.sort : 'valeur',
    group: ['set', 'ill', 'poke', 'lang', 'none'].includes(kept.group) ? kept.group : 'set', // rangé par sets au départ (revue du 27/11)
    view: kept.view === 'grille' || kept.view === 'liste' ? kept.view : '',               // '' : grille en Galerie, liste en Marché
    f: { lang: '', cond: '', grade: '', rev: false, sell: false },
    shown: 0, rows: null, sig: '',
    open: kept.open === true // détail de la valeur déplié (replié au départ, 12/12/2026)
  };
  const keep = () => save('colScreen', { sort: V.sort, group: V.group, view: V.view, open: V.open });
  const viewMode = () => V.view || (G() ? 'grille' : 'liste');

  /* ---------- Jeux : une même collection peut mélanger Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon et sport ---------- */
  const jeux = suite => colLigne(collection.map(it => [gameOf(it.key), it.qty || 1]), suite); // la rangée des jeux (app.js)
  // Un jeu touché dans cette rangée, sur Ma collection ou Vendre : on reste sur le même écran
  const goGame = g => switchGame(g, location.hash.split('?')[0]);

  /* ---------- Les cartes, prêtes à trier et filtrer ---------- */
  const langName = l => (LANG[l] ? LANG[l].name : l);
  function allRows() {
    const sig = collection.length + '|' + (collection.length ? collection[0].id + collection[collection.length - 1].id : '') + '|' + CARDS.length + '|' + userCur() + '|' + priceDate();
    if (V.rows && V.sig === sig && V.rowsOf === collection) return V.rows;
    const rows = [];
    collection.forEach((it, i) => {
      const c = BYKEY.get(it.key); if (!c) return;
      const e = ownValue(it, c), n = it.qty || 1;
      const names = Object.values(c.n || {}).join(' ');
      rows.push({ it, c, i, n, e, tot: e ? e.u * n : 0, hay: norm([names, cardName(c), setName(c.set), c.set.id, codeImprime(c.set), codeCourt(c.set), c.num, numLabel(c), ill(c), speciesFr(c)].join(' | ')) });
    });
    V.rows = rows; V.sig = sig; V.rowsOf = collection; return rows;
  }

  // Recherche tolérante : chaque mot doit se trouver dans la carte, à une faute près pour les mots de 4 lettres et plus
  // Même son, même écriture : « dracofeu » et « dracaufeu », « pikatchu » et « pikachu »
  const sound = w => w.replace(/eau|au/g, 'o').replace(/ph/g, 'f').replace(/qu|k|ck/g, 'c').replace(/tch/g, 'ch').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
  function dist(a, b, max) { // distance d'édition, arrêtée au-delà de max
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < low) low = cur[j]; }
      if (low > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }
  // Une faute permise à partir de 4 lettres, deux à partir de 8 ; on compare aussi le début d'un mot plus long (frappe en cours)
  function near(w, x) {
    const a = sound(w), b = sound(x), max = a.length >= 7 ? 2 : a.length >= 4 ? 1 : 0;
    return a === b || dist(a, b, max) <= max || (b.length > a.length && dist(a, b.slice(0, a.length), max) <= max);
  }
  function matcher(q) {
    const ws = norm(q).split(/[\s,]+/).filter(Boolean); if (!ws.length) return null;
    return r => ws.every(w => {
      if (r.hay.includes(w)) return true;
      if (w.length < 4) return false;
      if (!r.words) r.words = r.hay.split(/[^a-z0-9]+/).filter(x => x.length >= 3);
      return r.words.some(x => near(w, x));
    });
  }
  const filtCount = () => (V.f.lang ? 1 : 0) + (V.f.cond ? 1 : 0) + (V.f.grade ? 1 : 0) + (V.f.rev ? 1 : 0) + (V.f.sell ? 1 : 0);
  function filtered() {
    const m = matcher(V.q), f = V.f;
    return allRows().filter(r => (!m || m(r))
      && (!f.lang || r.it.lang === f.lang)
      && (!f.cond || (!r.it.grader && r.it.cond === f.cond))
      && (!f.grade || (f.grade === 'gradee' ? !!r.it.grader : !r.it.grader))
      && (!f.rev || r.it.rev)
      && (!f.sell || r.it.sell));
  }
  const byNum = (a, b) => (a.c.set.date || '').localeCompare(b.c.set.date || '') || a.c.s - b.c.s || String(a.c.num).localeCompare(String(b.c.num), undefined, { numeric: true });
  const SORTF = {
    valeur: (a, b) => b.tot - a.tot || byNum(a, b),
    recent: (a, b) => (b.it.date || '').localeCompare(a.it.date || '') || b.i - a.i,
    nom: (a, b) => cardName(a.c).localeCompare(cardName(b.c), LOCALE) || byNum(a, b),
    numero: byNum
  };

  /* ---------- Sets : avancement du set et du master set (avec les reverses) ---------- */
  let setIdx = null;
  function setCards(si) {
    if (!setIdx || setIdx.n !== CARDS.length) { setIdx = { n: CARDS.length, m: new Map() }; for (const c of CARDS) { if (c.x) continue; if (!setIdx.m.has(c.s)) setIdx.m.set(c.s, []); setIdx.m.get(c.s).push(c); } }
    return setIdx.m.get(si) || [];
  }
  function setProgress(si) { // cost : dans la monnaie affichée
    // Les cartes hors de la liste officielle (Mew R, G et B du 30ᵉ) ne comptent ni dans le total ni dans ce qui manque
    const hors = (window.CallItCollection && window.CallItCollection.horsSet) || (() => false);
    const all = setCards(si).filter(c => !hors(c)), have = new Set(), haveM = new Set();
    for (const it of collection) { const c = BYKEY.get(it.key); if (!c || c.s !== si || c.x || hors(c)) continue; have.add(c.num); haveM.add(c.num + (it.rev && quoteHolo(c) ? '|r' : '|n')); }
    const total = Math.max(all.length, (DB.sets[si] && DB.sets[si].count) || 0);
    const missing = all.filter(c => !have.has(c.num));
    const cost = missing.reduce((s, c) => s + (prixAff(price(c)) || 0), 0), unpriced = missing.filter(c => price(c) == null).length;
    let master = null;
    if (PKM) { const rev = all.filter(c => quoteHolo(c)); if (rev.length) master = { have: haveM.size, total: all.length + rev.length }; }
    return { have: have.size, total, missing: missing.length, cost, unpriced, master };
  }
  const pct = (a, b) => Math.max(a ? 3 : 0, Math.min(100, Math.round(a / Math.max(1, b) * 100)));

  /* ---------- Regroupements ---------- */
  function groupKey(r) {
    const { it, c } = r;
    if (V.group === 'ill') return ill(c) || F('Illustrateur inconnu');
    if (V.group === 'poke') return speciesName(c.dex) || cardName(c);
    if (V.group === 'lang') return langName(it.lang);
    return 's' + c.s;
  }
  function groups(rows) {
    if (V.group === 'none') return [{ k: '', rows, tot: rows.reduce((s, r) => s + r.tot, 0) }];
    const m = new Map();
    for (const r of rows) { const k = groupKey(r); if (!m.has(k)) m.set(k, { k, rows: [], tot: 0, n: 0 }); const g = m.get(k); g.rows.push(r); g.tot += r.tot; g.n += r.n; }
    const gs = [...m.values()];
    const name = g => (V.group === 'set' ? setName(DB.sets[+g.k.slice(1)]) : g.k);
    if (V.sort === 'nom') gs.sort((a, b) => name(a).localeCompare(name(b), LOCALE));
    else if (V.sort === 'numero' && V.group === 'set') gs.sort((a, b) => (DB.sets[+b.k.slice(1)].date || '').localeCompare(DB.sets[+a.k.slice(1)].date || ''));
    else if (V.sort === 'recent') gs.sort((a, b) => Math.max(...b.rows.map(r => r.i)) - Math.max(...a.rows.map(r => r.i)));
    else gs.sort((a, b) => b.tot - a.tot || b.n - a.n);
    return gs;
  }
  function groupHead(g) {
    const nb = g.rows.reduce((s, r) => s + r.n, 0);
    const right = `<span class="ce-gv"><b class="num">${moneyR(g.tot)}</b><span>${esc(F(nb > 1 ? '{0} cartes' : '{0} carte', nb.toLocaleString(LOCALE)))}</span></span>`;
    if (V.group !== 'set') return `<div class="ce-g"><div class="ce-gh"><h2 class="h2">${esc(g.k)}</h2>${right}</div></div>`;
    const si = +g.k.slice(1), st = DB.sets[si], p = setProgress(si);
    const rest = p.have >= p.total ? `<b class="gain">${esc(F('Set complet !'))}</b>` : p.missing ? `<a href="#/manque/${si}">${esc(F(p.missing > 1 ? '{0} manquantes · {1}' : '{0} manquante · {1}', p.missing.toLocaleString(LOCALE), moneyR(p.cost)))}${p.unpriced ? ' *' : ''}</a>` : '';
    return `<div class="ce-g"><div class="ce-gh"><h2 class="h2"><a href="#/recherche?set=${si}">${esc(setName(st))}</a></h2>${right}</div>
      <div class="ce-bar" role="img" aria-label="${esc(F('Set : {0} sur {1}', p.have, p.total))}"><i style="width:${pct(p.have, p.total)}%"></i></div>
      <div class="ce-bl"><span>${esc(F('Set : {0} sur {1}', p.have, p.total))}</span>${rest}</div>
      ${p.master ? `<div class="ce-bar m" role="img" aria-label="${esc(F('Master set : {0} sur {1}', p.master.have, p.master.total))}"><i style="width:${pct(p.master.have, p.master.total)}%"></i></div>
      <div class="ce-bl"><span>${esc(F('Master set : {0} sur {1}', p.master.have, p.master.total))}</span><span>${esc(F('reverses comprises'))}</span></div>` : ''}
      ${st && !st.x ? `<span class="ce-links"><a class="ce-link" href="#/set/${si}">${esc(F(p.have < p.total ? 'Cocher les cartes que j’ai' : 'Gérer ce set'))}${I.chev}</a>${p.missing && window.CallItManque ? `<a class="ce-link" href="#/manque/${si}">${esc(F('Compléter le set'))}${I.chev}</a>` : ''}</span>` : ''}
      ${p.unpriced && p.missing ? `<div class="ce-foot">* ${esc(p.unpriced > 1 ? F('{0} cartes manquantes n’ont pas de cote.', p.unpriced) : F('Une carte manquante n’a pas de cote.'))}</div>` : ''}</div>`;
  }

  /* ---------- Une carte : tuile (grille) ou ligne (liste) ---------- */
  function cardHtml(r) {
    const { it, c, e, n } = r, href = `#/carte/${encodeURIComponent(c.key)}?lang=${encodeURIComponent(it.lang)}`;
    const val = e ? ownMoney(e.u * n) : '—';
    if (viewMode() === 'grille') {
      const meta = [esc(numLabel(c)), exEtatH(it)].filter(Boolean).join(' · ');
      return `<a class="tile ce-t" href="${href}">${cimg(c, { lang: it.lang, it, badge: it.lang })}${n > 1 ? `<span class="ce-qty num">×${n}</span>` : ''}<span class="nm">${esc(cardName(c))}</span><span class="mt">${meta}</span><span class="ce-v num">${val}</span></a>`;
    }
    const pd = ownPaid(it), g = e && pd != null && e.how !== 'paye' ? (e.u - toUser(pd)) * n : null;
    const under = e && e.how === 'paye' ? F('au prix payé') : g != null ? (g >= 0 ? '+' : '') + ownMoney(g) : !e ? (it.grader ? F('à estimer') : F('pas de cote')) : F('payé ?');
    return `<a class="line" href="${href}"><span class="thumb">${cimg(c, { lang: it.lang, it })}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${[exH(it), esc(setName(c.set) + ' ' + numCode(c)), n > 1 ? n + ' ×' : ''].filter(Boolean).join(' · ')}</span></span><span class="px"><b class="num">${val}</b>${under ? `<span class="${g == null ? '' : g >= 0 ? 'gain' : 'loss'}" style="font-weight:600">${esc(under)}</span>` : ''}</span></a>`;
  }

  /* ---------- Affichage par paquets ---------- */
  // La liste à plat : un en-tête de groupe, puis ses cartes. On en dessine PAGE cartes à la fois.
  function plan() {
    const rows = filtered(), sf = SORTF[V.sort] || SORTF.valeur, out = [];
    for (const g of groups(rows)) { g.rows.sort(sf); out.push({ g }); for (const r of g.rows) out.push({ r }); }
    return { rows, out };
  }
  function chunk(out, from) {
    let i = from, n = 0, html = '', open = false;
    const close = () => { if (open) { html += '</div>'; open = false; } };
    const wrap = viewMode() === 'grille' ? '<div class="grid ce-grid">' : '<div class="list ce-list">';
    while (i < out.length && (n < PAGE || !out[i].r)) {
      const x = out[i];
      if (x.g) { if (n >= PAGE) break; close(); if (V.group !== 'none') html += groupHead(x.g); }
      else { if (!open) { html += wrap; open = true; } html += cardHtml(x.r); n++; }
      i++;
    }
    close();
    return { html, next: i };
  }
  let PLAN = null, io = null;
  function moreBox(next) {
    if (!PLAN || next >= PLAN.out.length) return '';
    const left = PLAN.out.slice(next).filter(x => x.r).length;
    return `<div class="ce-more" id="ce-more" data-next="${next}"><button class="btn small" data-ce="more">${esc(F(left > 1 ? 'Voir les {0} cartes suivantes' : 'Voir la carte suivante', left.toLocaleString(LOCALE)))}</button></div>`;
  }
  function listHtml() {
    PLAN = plan(); const P = PLAN;
    window.CallItListe = { page: location.hash, cles: () => P.out.filter(x => x.r).map(x => x.r.c.key) }; // d'une carte à la suivante (carte-suivante.js)
    if (!PLAN.rows.length) {
      const any = V.q || filtCount();
      return `<div class="pad" style="margin-top:16px"><div class="panel stack ce-empty"><b>${esc(any ? F('Aucune carte ne correspond') : F('Aucune carte de ce jeu'))}</b>${V.q ? `<div class="sub">${esc(F('Rien pour « {0} » dans ta collection.', V.q))}</div>` : ''}<div class="row" style="gap:8px;flex-wrap:wrap">${V.q ? `<a class="btn small" href="#/recherche?q=${encodeURIComponent(V.q)}">${esc(F('Chercher « {0} » dans toutes les cartes', V.q))}</a>` : ''}${any ? `<button class="btn small" data-ce="reset">${esc(F('Tout afficher'))}</button>` : ''}</div></div></div>`;
    }
    const c = chunk(PLAN.out, 0);
    return c.html + moreBox(c.next);
  }
  function showMore() {
    const box = document.getElementById('ce-more'); if (!box || !PLAN) return;
    const c = chunk(PLAN.out, +box.dataset.next);
    box.insertAdjacentHTML('beforebegin', c.html);
    const nb = moreBox(c.next); box.outerHTML = nb; watchMore();
  }
  function watchMore() {
    if (io) io.disconnect();
    const box = document.getElementById('ce-more'); if (!box || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) showMore(); }, { rootMargin: '900px 0px' });
    io.observe(box);
  }
  function countTxt(rows) {
    const n = rows.reduce((s, r) => s + r.n, 0), all = allRows().reduce((s, r) => s + r.n, 0);
    return n === all ? F(n > 1 ? '{0} cartes' : '{0} carte', n.toLocaleString(LOCALE)) : F('{0} sur {1} cartes', n.toLocaleString(LOCALE), all.toLocaleString(LOCALE));
  }
  // Refaire seulement la liste (recherche, tri, filtres) : le champ de recherche garde le clavier
  function redrawList() {
    const box = document.getElementById('ce-body'); if (!box) return render();
    box.innerHTML = listHtml();
    const cnt = document.getElementById('ce-count'); if (cnt && PLAN) cnt.textContent = countTxt(PLAN.rows);
    const fb = document.querySelector('[data-ce="filters"]'); if (fb) fb.outerHTML = filterBtn();
    const x = document.querySelector('[data-ce="clear"]'); if (x) x.hidden = !V.q;
    watchMore();
  }

  /* ---------- En-tête : valeur, mouvement, plus-value ---------- */
  function chgTxt(c, court) {
    const abs = Math.abs(c.abs) < 0.005 ? 0 : c.abs, p = abs === 0 ? 0 : c.pct * 100, r = (Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p)) || 0;
    if (court) return r === 0 ? F('stable') : `${r > 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %`;
    if (abs !== 0 && r !== 0 && Math.abs(abs) < 0.5) return `${r > 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %`;
    return abs === 0 || (r === 0 && Math.abs(abs) < 1) ? `${moneyR(0)} (${F('stable')})` : `${abs >= 0 ? '+' : ''}${moneyR(abs)} (${r >= 0 ? '+' : ''}${r.toLocaleString(LOCALE)} %)`;
  }
  // Les deux morceaux du mouvement, pour les écrire à deux endroits : le montant (absent si rien n'a bougé ou s'il fait moins de 0,50 €) et le pourcentage
  function chgParts(c) {
    const abs = Math.abs(c.abs) < 0.005 ? 0 : c.abs, p = abs === 0 ? 0 : c.pct * 100, r = (Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p)) || 0;
    const pc = `${r >= 0 ? '+' : ''}${r.toLocaleString(LOCALE)}\u00a0%`;
    if (abs !== 0 && r !== 0 && Math.abs(abs) < 0.5) return { p: pc };
    if (abs === 0 || (r === 0 && Math.abs(abs) < 1)) return { p: F('stable') };
    return { m: `${abs >= 0 ? '+' : ''}${moneyR(abs)}`, p: pc };
  }
  /* Courbe de la valeur (ordinateur seulement, 12/12/2026). Échelle d'au moins ±3 % autour de la valeur : un petit mouvement
     reste presque plat au lieu d'avoir l'air d'une chute. Verte si la valeur a monté sur la période, rouge sinon. */
  function sparkSvg() {
    const w = 600, h = 120, K = window.CallItCollection, d = K && K.data ? K.data() : null;
    if (!d) return `<svg class="ce-s0" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="M0 ${h}H${w}" vector-effect="non-scaling-stroke"/></svg><div class="ce-sx" aria-hidden="true"><span>&nbsp;</span></div>`; // pas encore de courbe : sa place est gardée
    const v = d.v.slice(-90), n = v.length, last = v[n - 1];
    let mn = Math.min(...v), mx = Math.max(...v); const pad = Math.max(last * 0.03, 0.5), mid = (mn + mx) / 2;
    if (mx - mn < 2 * pad) { mn = mid - pad; mx = mid + pad; }
    const y = x => (h - 8 - (x - mn) / (mx - mn) * (h - 16)).toFixed(1), X = i => (i / (n - 1) * w).toFixed(1);
    const line = v.map((x, i) => `${X(i)} ${y(x)}`).join(' L'), up = last >= v[0] - 0.005, col = up ? 'var(--gain)' : 'var(--loss)';
    const t0 = Date.parse(d.start + 'T12:00:00Z') + (d.v.length - n) * 864e5;
    const fd = t => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(F('Valeur de ta collection'))}"><defs><linearGradient id="ce-sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      <path d="M${line} L${w} ${h} L0 ${h}Z" fill="url(#ce-sg)"/><path d="M${line}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      <div class="ce-sx"><span>${esc(fd(t0))}</span><span>${esc(fd(t0 + (n - 1) * 864e5))}</span></div>`;
  }
  /* Mouvement à côté de la valeur : « +2 € depuis le 11 déc. ». Son pourcentage est en pastille à droite du titre (29/12/2026 au soir, Jérémie :
     « le pourcentage, tu peux le mettre directement à côté de valeur de ta collection ») : plus deux nombres à la suite. Sans montant à écrire,
     ou sans place, la pastille descend à la place du montant, devant la période (classe « court », posée par tient()). */
  const mouvement = () => (window.CallItCollection && window.CallItCollection.change ? window.CallItCollection.change() : null);
  const pcMvt = (d, plus = '') => `<i class="ce-pc num ${d.c.abs > -0.005 ? 'gain' : 'loss'}${plus}" data-noi18n>${esc(chgParts(d.c).p)}</i>`;
  function moveInline() {
    const d = mouvement();
    if (!d) return `<span class="ce-mv ce-wait">${esc(F('suivi en cours'))}</span>`;
    const m = chgParts(d.c).m;
    return `<span class="ce-mv"${m ? '' : ' data-sans'}>${m ? `<b class="num ${d.c.abs > -0.005 ? 'gain' : 'loss'} ce-lg">${esc(m)}</b>` : ''}${pcMvt(d, ' ce-ct')} <span>${esc(d.label.charAt(0).toLowerCase() + d.label.slice(1))}</span></span>`;
  }
  const pcValeur = () => { const d = mouvement(); return d ? pcMvt(d) : ''; };
  // Le même mouvement sous la vitrine de l'accueil, en % seul : elle avait son propre calcul, « -9 % » quand Ma collection écrivait « -11 % » (25/12/2026)
  function moveVitrine() {
    const d = window.CallItCollection && window.CallItCollection.change ? window.CallItCollection.change() : null;
    return d && Math.abs(d.c.abs) >= 0.005 ? `<span class="vt-ch ${d.c.abs > 0 ? 'gain' : 'loss'}">${chgTxt(d.c, true)}<span> ${esc(d.label.charAt(0).toLowerCase() + d.label.slice(1))}</span></span>` : '';
  }
  // Grande collection sur un petit téléphone : le mouvement s'écrit en % seul au lieu de passer à la ligne, et le bloc garde sa hauteur d'un jeu à l'autre
  function tient() {
    const vm = document.querySelector('#app .ce-vm'), l = vm && vm.querySelector('.ce-vl'), m = l && l.querySelector('#ce-chg'); if (!m) return;
    vm.classList.remove('court');
    const a = l.firstElementChild, t = vm.querySelector('.ce-lt'), mv = m.querySelector('.ce-mv');
    vm.classList.toggle('court', !!(mv && mv.hasAttribute('data-sans')) || m.offsetTop > a.offsetTop + a.offsetHeight - 6 || !!(t && t.scrollWidth > t.clientWidth + 1));
    pastilles();
  }
  // Les pastilles des deux cases (plus-value, gain réel) : à droite du titre si elles y tiennent dans les deux cases, sinon à droite du montant
  function pastilles() {
    const g = document.querySelector('#app #ce-det:not([hidden]) .ce-gains'); if (!g) return;
    g.classList.remove('ce-gbas');
    g.classList.toggle('ce-gbas', [...g.querySelectorAll('.ce-bx')].some(b => { const p = b.querySelector('.ce-pc'), t = b.firstElementChild; return p && p.offsetTop > t.offsetTop + t.offsetHeight / 2; }));
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tient);
  window.addEventListener('resize', tient, { passive: true });
  /* En-tête allégé (Jérémie, 12/12/2026) : la valeur et son évolution sur une ligne, le reste (plus-value, gain réel,
     hausses et baisses du jour) derrière le bouton ⌄, comme « Mes Pokémon préférés ». Choix gardé sur l'appareil. */
  /* Le même haut d'écran sur les quatre onglets et dans tous les jeux (25/12/2026) : sans la valeur, « Mes envies », « Mes classeurs » et
     « Mes decks » faisaient remonter les jeux et les onglets de 93 px au téléphone, de 222 px sur ordinateur. « Mes Pokémon préférés »
     n'existe que pour Pokémon : à côté de la valeur sur ordinateur, sous les onglets de « Mes cartes » au téléphone. */
  const large = matchMedia('(min-width: 860px)');
  large.addEventListener('change', () => { if (document.querySelector('#app .ce-top')) render(true); });
  const prefs = () => (window.CallItCompteur ? CallItCompteur.bloc() : '');
  const cartesIci = () => allRows().length > 0 || mesScelles().length > 0;
  function haut() {
    if (!DB || (!collection.length && !mesScelles().length)) return '';
    // Ordinateur (12/12/2026, « très vide, pas très vivant ») : valeur et « Mes Pokémon préférés » côte à côte, courbe de valeur dans le bloc
    const p = large.matches ? prefs() : '';
    setTimeout(() => { fillDay().catch(() => {}); }, 0); queueMicrotask(tient); // posé juste après l'écran, avant qu'il ne soit peint
    return `<div class="pad ce-top${p ? ' duo' : ''}">${valueBlock()}${p}</div>`;
  }
  // Le pourcentage du gain dans une pastille (la même que sur Vendre), à droite du titre de la case, et le gain en euros dessous : plus deux chiffres
  // à la suite, « ça se comprend mal », ni de pastille à la ligne sous le montant, « ça rajoute des trucs » (29/12/2026, Jérémie).
  const gainPc = (gain, base, plus) => `<i class="ce-pc num ${plus ? 'gain' : 'loss'}" data-noi18n>${gain >= 0 ? '+' : ''}${Math.round(gain / base * 100) || 0}\u00a0%</i><b class="num ${plus ? 'gain' : 'loss'}">${esc(`${gain >= 0 ? '+' : ''}${moneyR(gain)}`)}</b>`;
  function valueBlock() {
    const p = portfolio();
    if (!cartesIci()) return `<div class="ce-val"><div class="ce-vh"><div class="ce-vm"><span class="ce-lab">${esc(F('Valeur de ta collection'))}</span><span class="ce-vl"><b class="ce-big num">${moneyR(0)}</b></span></div></div><div class="ce-spark">${sparkSvg()}</div></div>`; // des cartes dans un autre jeu, aucune dans celui-ci
    const gain = p.base ? gainPc(p.gain, p.base, p.gain >= 0) : `<b class="ce-wait">${esc(F('indique tes prix payés'))}</b>`;
    return `<div class="ce-val${V.open ? ' open' : ''}"><div class="ce-vh"><div class="ce-vm"><span class="ce-lt"><span class="ce-lab">${esc(F('Valeur de ta collection'))}</span><span id="ce-pv">${pcValeur()}</span></span><span class="ce-vl"><b class="ce-big num">${moneyR(p.value)}</b><span id="ce-chg">${moveInline()}</span></span></div>
      <button class="cp-pl" data-ce="open" aria-expanded="${V.open}" aria-controls="ce-det" aria-label="${esc(V.open ? F('Masquer le détail') : F('Voir le détail'))}">${I.down}</button></div>
      <div class="ce-spark" id="ce-spark">${sparkSvg()}</div>
      <div id="ce-det"${V.open ? '' : ' hidden'}><div class="ce-two ce-gains"><div class="ce-bx"><span class="ce-gt">${esc(F('Plus-value'))}</span>${gain}${p.paid ? `<span class="ce-gs">${esc(F('pour {0} payés', moneyR(p.paid)))}</span>` : ''}</div>${soldBox()}</div><div id="ce-day">${DAY.html}</div></div></div>`;
  }

  // Gain réel : ce que les cartes vendues ont rapporté, frais déduits, par rapport à leur prix payé (seulement s'il y a des ventes)
  function soldBox() {
    const m = window.CallItCollection && window.CallItCollection.soldSum ? window.CallItCollection.soldSum() : null; if (!m) return '';
    const g = m.base > 0 ? gainPc(m.gain, m.base, m.gain > -0.005) : `<b class="ce-wait">${esc(F('prix payés inconnus'))}</b>`;
    return `<a class="ce-sold" href="#/vendues"><div class="ce-bx"><span class="ce-gt">${esc(F('Gain réel'))}</span>${g}<span class="ce-gs">${esc(m.n > 1 ? F('{0} cartes vendues', m.n) : F('1 carte vendue'))}</span></div>${I.chev}</a>`;
  }

  /* ---------- Hausses et baisses du jour sur MES cartes (30/11/2026) ----------
     Cote CallIt! du dernier relevé du matin comparée à celle du relevé d'avant (historique/NN.json, le même que la courbe d'une carte).
     Pokémon seulement : les autres jeux n'ont pas encore de relevé quotidien. Cartes gradées à part (leur valeur est celle de l'utilisateur).
     Rien ne s'affiche tant que les relevés ne sont pas chargés, ni quand aucune de mes cartes n'a bougé d'au moins 2 %. */
  const DAY = { sig: '', html: '', busy: false };
  const histNum = cm => String(cm % 100).padStart(2, '0');
  async function histFile(n) {
    if (HIST.has(n)) return HIST.get(n);
    let h = null; try { const r = await fetch('historique/' + n + '.json', { cache: 'no-cache' }); h = r.ok ? await r.json() : null; } catch (e) { h = null; }
    if (h) HIST.set(n, h); return h;
  }
  function dayRow(x) {
    const up = x.r > 0, pct = Math.round(x.r * 100) || (up ? 1 : -1);
    return `<a class="ce-dl" href="#/carte/${encodeURIComponent(x.c.key)}"><span class="ce-dn">${esc(cardName(x.c))}</span><b class="num ${up ? 'gain' : 'loss'}">${up ? '+' : '−'}${Math.abs(pct)} %</b></a>`;
  }
  function dayHtml(moves, day, prev) {
    if (!moves.length) return '';
    const up = moves.filter(x => x.r > 0).sort((a, b) => b.d - a.d).slice(0, 3), dn = moves.filter(x => x.r < 0).sort((a, b) => a.d - b.d).slice(0, 3);
    const fd = s => new Date(s + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
    // Relevé de la veille manquant (jour sans guide Cardmarket) : on dit depuis quand on compare
    const gap = prev ? Math.round((Date.parse(day) - Date.parse(prev)) / 864e5) : 1, when = gap > 1 ? F('depuis le {0}', fd(prev)) : F('cote du {0}', fd(day));
    const col = (l, xs) => `<div><span>${esc(F(l))}</span>${xs.length ? xs.map(dayRow).join('') : `<b class="ce-wait">${esc(F('aucune'))}</b>`}</div>`;
    return `<div class="ce-day"><div class="ce-dh">${esc(F('Aujourd’hui sur tes cartes'))}<span>${esc(when)}</span></div><div class="ce-two">${col('En hausse', up)}${col('En baisse', dn)}</div></div>`;
  }
  async function fillDay() {
    if (!PKM || typeof HIST === 'undefined') { DAY.html = ''; return; }
    const items = collection.map(it => [it, BYKEY.get(it.key)]).filter(([it, c]) => c && c.cm && !it.grader);
    const sig = items.length + ':' + items.reduce((s, [it]) => s + (it.qty || 1), 0) + ':' + (typeof priceDate === 'function' ? priceDate() : '');
    if (sig === DAY.sig || DAY.busy) return;
    DAY.busy = true;
    try {
      const files = {}; await Promise.all([...new Set(items.map(([, c]) => histNum(c.cm)))].map(async n => { files[n] = await histFile(n); }));
      // Dernier jour du relevé : le plus long tableau trouvé (une carte sans relevé ce jour-là a « null » à la fin)
      let last = null; for (const h of Object.values(files)) if (h && h.p) { const k = Object.values(h.p)[0]; if (k) { const d = new Date(Date.parse(h.start + 'T12:00:00') + (k.length - 1) * 864e5).toISOString().slice(0, 10); if (!last || d > last) last = d; } }
      const per = new Map(); let prevDay = null;
      for (const [it, c] of items) {
        const h = files[histNum(c.cm)], a = h && h.p && h.p[c.cm]; if (!a || a.length < 2) continue;
        const day = new Date(Date.parse(h.start + 'T12:00:00') + (a.length - 1) * 864e5).toISOString().slice(0, 10);
        const v1 = a[a.length - 1]; if (day !== last || v1 == null) continue; // pas de relevé ce matin pour cette carte
        let i = a.length - 2; while (i >= 0 && a[i] == null) i--; if (i < 0 || !a[i]) continue;
        const r = v1 / a[i] - 1, e = ownValue(it, c); if (!e || !isFinite(r)) continue;
        const pd = new Date(Date.parse(h.start + 'T12:00:00') + i * 864e5).toISOString().slice(0, 10); if (!prevDay || pd > prevDay) prevDay = pd;
        const d = e.u * (1 - 1 / (1 + r)) * (it.qty || 1); // ce que l'exemplaire a gagné ou perdu depuis le relevé d'avant
        // Moins de 2 % : pas un mouvement. Plus de 50 % d'un relevé à l'autre : presque toujours une erreur du guide, pas montrée ici
        if (Math.abs(r) < 0.02 || Math.abs(r) > 0.5 || Math.abs(d) < 0.05) continue;
        const x = per.get(c.key); if (x) x.d += d; else per.set(c.key, { c, r, d });
      }
      DAY.html = last ? dayHtml([...per.values()], last, prevDay) : ''; DAY.sig = sig;
    } finally { DAY.busy = false; }
    const b = document.getElementById('ce-day'); if (b && b.innerHTML !== DAY.html) b.innerHTML = DAY.html;
  }
  const seg = () => colTabs('col'); // Mes cartes, Mes envies, Mes decks (11/12/2026, app.js)
  const filterBtn = () => { const n = filtCount(); return `<button class="btn small ce-fbtn${n ? ' on' : ''}" data-ce="filters" data-og="filtres" aria-haspopup="dialog" aria-label="${esc(F('Trier et filtrer'))}">${I.filt}<span>${esc(F('Filtres'))}</span>${n ? `<span class="num">(${n})</span>` : ''}</button>`; };
  /* Une seule rangée de boutons sous les onglets (Jérémie, 29/12/2026 : « encore beaucoup de boutons ») : le jeu, la recherche et « Filtres »,
     qui range aussi le tri et l'affichage. Dessous, une ligne de texte : comment c'est rangé, et combien de cartes. Avant : trois rangées
     et dix boutons (le jeu, le nombre, la recherche, le tri, les filtres, cinq rangements, grille ou liste). */
  const outils = () => `<label class="ce-q" data-og="q"><span class="sr">${esc(F('Chercher dans ma collection'))}</span>${I.search}<input id="ce-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(F('Chercher…'))}" value="${esc(V.q)}"><button class="ce-clear" data-ce="clear" aria-label="${esc(F('Effacer'))}"${V.q ? '' : ' hidden'}>${I.x}</button></label>${filterBtn()}`;
  function addRow() {
    const sellN = collection.filter(it => it.sell && BYKEY.has(it.key)).length;
    // Un seul chemin (Jérémie, 06/12/2026) : « Scanner » ouvre le même choix que l'accueil et le menu (une carte, un album,
    // un set). Ajouter une carte par son nom : la Recherche (barre du bas).
    const scan = window.CallItScanSheet ? `<button class="btn small primary" data-ce="scan">${I.cam}<span>${esc(F('Scanner'))}</span></button>` : `<a class="btn small primary" href="#/scanner">${I.cam}<span>${esc(F('Scanner'))}</span></a>`;
    return `<div class="pad ce-add col-tools">${scan}${sellN ? `<a class="btn small" href="#/revente">${SVG('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.6" cy="8.6" r="1.2"/>', 16)}<span>${esc(F('À revendre'))}</span><span class="num">(${sellN})</span></a>` : ''}</div>`;
  }
  const GROUPES = () => [['set', 'Sets'], ...(DB.ills && DB.ills.length ? [['ill', 'Illustrateurs']] : []), ...(PKM ? [['poke', 'Pokémon']] : []), ['lang', 'Langues'], ['none', 'Sans rangement']];
  /* 29/12/2026 (Jérémie, sur ordinateur : « dans ranger par jusqu'à 9 cartes, c'est pas très beau ») : sur ordinateur, « Ranger par » et le
     nombre de cartes rejoignent la rangée du jeu, de la recherche et des filtres (dansLigne) au lieu d'une ligne étirée d'un bord à l'autre. */
  function groupRow(dansLigne) {
    const l = GROUPES(), cur = l.find(x => x[0] === V.group) || l[0];
    return `<div class="${dansLigne ? 'ce-rang ce-rang-l' : 'pad ce-rang'}"><span class="sub">${esc(F('Ranger par'))}</span><button type="button" class="btn small ce-menu ce-nu" data-ce="groupmenu" aria-haspopup="dialog" aria-label="${esc(F('Ranger par') + ' : ' + F(cur[1]))}"><span>${esc(F(cur[1]))}</span>${chevBas}</button><span class="ce-total sub" id="ce-count">${esc(countTxt(filtered()))}</span></div>`;
  }

  /* ---------- L'écran ---------- */
  function screen() {
    if (!DB) return '';
    const title = G() || J() ? F('Ma collection') : F('Portefeuille');
    // Modèle d'écran commun : menu ☰ à gauche (posé par voyage.js), titre collé à droite, une seule action à droite (« ⋯ »)
    const head = `<div class="top top-start"><h1 class="title">${esc(title)}</h1><button class="iconbtn" data-ce="menu" aria-haspopup="dialog" aria-label="${esc(F('Plus d’options'))}">${I.more}</button></div>`;
    const rows = allRows();
    if (!cartesIci()) {
      const arr = window.CallItArrivee;
      return head + haut() + seg() + jeux() + (arr ? arr.rappel() : '') + videRiche({ demo: 'collection', titre: esc(collection.length ? F('Aucune carte de {0} dans ta collection', GI.name) : F('Commence ta collection')), texte: esc(F('Une photo suffit : on reconnaît la carte et tu vois sa cote. La valeur de ta collection se calcule toute seule.')),
        points: [esc(F('Valeur totale et courbe sur 30 jours')), esc(F('Hausses et baisses du jour')), esc(F('Tes classeurs et ta salle 3D'))],
        actions: [['#/scanner', esc(F('Scanner ma première carte')), true], ...(PKM ? [['#/scan', esc(F('Scanner tout mon album'))]] : [])] }) + (arr && !collection.length ? arr.vide() : '') + `${collection.length ? addRow() : ''}${collection.length ? `<div class="pad">${typeof importBox === 'function' ? importBox() : ''}</div>` : `<div class="pad">${typeof importBox === 'function' ? importBox('vide') : ''}</div>`}${tabs('collection')}`;
    }
    const al = colExtra('alert'), pr = large.matches ? '' : prefs();
    return head + haut() + `${seg()}${jeux(outils() + (large.matches ? groupRow(true) : ''))}${pr ? `<div class="pad">${pr}</div>` : ''}${al ? `<div class="pad">${al}</div>` : ''}${(b => b ? `<div class="pad">${b}</div>` : '')(window.CallItArrivee && CallItArrivee.blocSets ? CallItArrivee.blocSets() : '')}${large.matches ? '' : groupRow()}
      <div id="ce-body">${listHtml()}</div>
      ${mySealedBlock()}
      ${!G() ? colExtra('curve') : ''}
      ${window.CallItArrivee && CallItArrivee.ligneFacon ? CallItArrivee.ligneFacon() : ''}
      <div class="pad ce-src">${esc(F('Estimation : cote {0} du jour, selon l’état et la langue de chaque carte.', SRC()))}</div>${tabs('collection')}`;
  }

  /* ---------- Fenêtres : filtres et « plus d'options » ---------- */
  function sheet(html, onClose) {
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in ce-sheet" method="dialog">${html}</form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const v = d.returnValue, f = d.querySelector('form'); if (onClose) onClose(v, f); d.remove(); });
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.showModal(); return d;
  }
  function openFilters() {
    const rows = allRows(), langs = [...new Set(rows.map(r => r.it.lang))], conds = CONDS.filter(([k]) => rows.some(r => !r.it.grader && r.it.cond === k));
    const hasG = rows.some(r => r.it.grader), hasRev = rows.some(r => r.it.rev), hasSell = rows.some(r => r.it.sell);
    const sel = (name, label, opts, cur) => `<label class="field">${esc(F(label))}<select name="${name}"><option value="">${esc(F('Toutes'))}</option>${opts.map(([k, l]) => `<option value="${esc(k)}"${cur === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const ck = (name, label, on) => `<label class="rs-chk"><input type="checkbox" name="${name}"${on ? ' checked' : ''}>${esc(F(label))}</label>`;
    // Le groupe prend le nom écrit à côté (aria-labelledby) : un aria-label serait retraduit par la page, et en anglais « Affichage » →
    // « Display » → « Booster box » (« Display » est aussi le mot français d'une boîte de boosters). Même raison pour data-noi18n.
    const rad = (name, opts, cur) => `<div class="ce-rads" role="radiogroup" aria-labelledby="ce-k-${name}">${opts.map(([k, l]) => `<label class="ce-rad"><input type="radio" class="sr" name="${name}" value="${k}"${cur === k ? ' checked' : ''}><span class="chip">${esc(F(l))}</span></label>`).join('')}</div>`;
    sheet(`<b style="font-size:17px">${esc(F('Trier et filtrer'))}</b>
      <div class="ce-bloc"><span class="ce-k" id="ce-k-sort" data-noi18n>${esc(F('Trier par'))}</span>${rad('sort', SORTS, V.sort)}</div>
      <div class="ce-bloc"><span class="ce-k" id="ce-k-view" data-noi18n>${esc(F('Affichage'))}</span>${rad('view', [['grille', 'Grille'], ['liste', 'Liste']], viewMode())}</div>
      ${langs.length > 1 ? sel('lang', 'Langue', langs.map(l => [l, langName(l)]), V.f.lang) : ''}
      ${conds.length > 1 ? sel('cond', 'État', conds.map(([k, n]) => [k, n]), V.f.cond) : ''}
      ${hasG ? sel('grade', 'Gradées', [['gradee', F('Seulement les gradées')], ['brute', F('Sans les gradées')]], V.f.grade) : ''}
      ${hasRev ? ck('rev', 'Seulement les reverses', V.f.rev) : ''}
      ${hasSell ? ck('sell', 'Seulement les cartes à revendre', V.f.sell) : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:4px"><button class="btn small primary" value="ok">${esc(F('Appliquer'))}</button>${filtCount() ? `<button class="btn small" value="reset">${esc(F('Tout effacer'))}</button>` : ''}</div>`,
    (v, f) => {
      if (v === 'reset') V.f = { lang: '', cond: '', grade: '', rev: false, sell: false };
      else if (v === 'ok') {
        V.f = { lang: f.lang ? f.lang.value : '', cond: f.cond ? f.cond.value : '', grade: f.grade ? f.grade.value : '', rev: !!(f.rev && f.rev.checked), sell: !!(f.sell && f.sell.checked) };
        if (f.sort && SORTS.some(x => x[0] === f.sort.value)) V.sort = f.sort.value;
        if (f.view && f.view.value && f.view.value !== viewMode()) V.view = f.view.value;
        keep();
      }
      else return;
      redrawList();
    });
  }
  function openMenu() {
    const sellN = collection.filter(it => it.sell && BYKEY.has(it.key)).length;
    const care = typeof revExtra === 'function' ? revExtra('careBtn') : '';
    const d = sheet(`<b style="font-size:17px">${esc(F('Plus d’options'))}</b>
      <div class="stack" style="gap:8px">
        <a class="extlink" href="#/revente">${esc(F('Mes cartes à revendre'))}${sellN ? ` <span class="num">(${sellN})</span>` : ''}${I.chev}</a>
        ${care ? `<div class="ce-care">${care}</div>` : ''}
        <a class="extlink" href="#/envies">${esc(F('Mes envies'))}${I.chev}</a>
        <label class="extlink ce-joue"><span><b>${esc(F('Je joue aussi'))}</b><span class="small">${esc(F('Affiche « Mes decks » dans Ma collection'))}</span></span><input type="checkbox" class="ctr-sw" role="switch" data-ce="joue"${S.joue || myDecks.length ? ' checked' : ''}${myDecks.length ? ' disabled' : ''}></label>
        ${typeof openFaceSheet === 'function' ? `<button type="button" class="extlink ce-face" data-ce="face">${esc(F('Affichage'))} : ${esc(F((FACES.find(x => x[0] === curFace()) || ['', ''])[1]))}${I.chev}</button>` : ''}
      </div>
      ${typeof importBox === 'function' ? importBox() : ''}`);
    d.addEventListener('click', e => { if (e.target.closest('a[href^="#/"]')) d.close(); });
  }

  /* ---------- Actions ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-ce]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const a = el.dataset.ce;
    if (a === 'game') goGame(el.dataset.v);
    else if (a === 'groupmenu') menuBouton(el, F('Ranger par'), GROUPES().map(([k, l]) => [k, F(l), null]), V.group, v => { V.group = v; keep(); const r = document.querySelector('#app .ce-rang'); if (r) r.outerHTML = groupRow(r.classList.contains('ce-rang-l')); redrawList(); });
    else if (a === 'filters') openFilters();
    else if (a === 'menu') openMenu();
    else if (a === 'face') { const d = el.closest('dialog'); if (d) d.close(); openFaceSheet(); }
    else if (a === 'more') showMore();
    else if (a === 'scan') window.CallItScanSheet();
    else if (a === 'open') {
      V.open = !V.open; keep();
      const v = el.closest('.ce-val'), d = document.getElementById('ce-det');
      if (v) v.classList.toggle('open', V.open); if (d) d.hidden = !V.open; pastilles();
      el.setAttribute('aria-expanded', V.open); el.setAttribute('aria-label', V.open ? F('Masquer le détail') : F('Voir le détail'));
    }
    else if (a === 'clear') { e.preventDefault(); V.q = ''; const q = document.getElementById('ce-q'); if (q) { q.value = ''; q.focus(); } redrawList(); }
    else if (a === 'reset') { V.q = ''; V.f = { lang: '', cond: '', grade: '', rev: false, sell: false }; const q = document.getElementById('ce-q'); if (q) q.value = ''; redrawList(); }
  });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.ce === 'joue') { S.joue = e.target.checked; saveS(); const sg = document.querySelector('#app .ce-seg'); if (sg) sg.parentElement.outerHTML = seg(); return; } });
  let typing = 0;
  document.addEventListener('input', e => {
    if (e.target.id !== 'ce-q') return;
    V.q = e.target.value; clearTimeout(typing); typing = setTimeout(redrawList, 120);
  });
  document.addEventListener('keydown', e => { if (e.target.id === 'ce-q' && e.key === 'Enter') e.target.blur(); });
  // Le mouvement sur 30 jours arrive après coup (courbe calculée à partir des relevés) : on le pose quand il est prêt
  document.addEventListener('callit:curve', () => {
    const b = document.getElementById('ce-chg'), O = window.CallItOnglets, h = moveInline(), h0 = b && (O ? O.net(b).innerHTML : ''), t = document.createElement('i'); t.innerHTML = h;
    if (b && h0 !== t.innerHTML) { b.innerHTML = h; if (O) O.roule(b, h0); }
    const pv = document.getElementById('ce-pv'), p1 = pcValeur(), p0 = pv && (O ? O.net(pv).innerHTML : pv.innerHTML); t.innerHTML = p1;
    if (pv && p0 !== t.innerHTML) { pv.innerHTML = p1; if (O) O.roule(pv, p0); }
    tient();
    poseVitrine();
    const sp = document.getElementById('ce-spark'); if (!sp) return;
    const vide = sp.querySelector('.ce-s0'); sp.innerHTML = sparkSvg(); const c = sp.querySelector('svg:not(.ce-s0)');
    if (vide && c && !calmMotion()) c.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }); // elle monte dans la place gardée
  });

  const poseVitrine = () => { const e = document.querySelector('#app .vt:not(.sans-infos) .vt-mv'); if (e) e.innerHTML = moveVitrine(); };
  poseVitrine(); // l'accueil a pu s'afficher avant ce fichier

  window.CallItColScreen = {
    view: () => { const h = screen(); setTimeout(watchMore, 0); return h; },
    haut, moveVitrine,
    reset: () => { V.rows = null; V.q = ''; V.f = { lang: '', cond: '', grade: '', rev: false, sell: false }; }
  };
  // Les cartes ont pu finir de charger avant ce fichier : on refait alors l'affichage
  if (DB && S.face && /^#\/collection/.test(location.hash)) render();
})();
