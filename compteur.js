/* CallIt! · Compteur par Pokémon (05/12/2026, idée de Jérémie) : « combien de cartes de mon Pokémon existent, combien j'en ai ».
   - Écran #/compteur/<n° Pokédex> : un mur d'emplacements (une case = une vraie carte de la base, rangées par date de sortie,
     celles que j'ai en couleur, les manquantes en image pâlie (11/12), les caméos en pointillés), le détail par rareté et par époque (repliables), puis toutes les cartes.
   - Bloc « Mes Pokémon préférés » (Ma collection, accueil) : un compteur par Pokémon préféré, en rangée qui défile, repliable.
   - Recherche d'un Pokémon : « Tu en as X sur N » + « Mon compteur » (ou « Collectionner ce Pokémon » s'il n'est pas préféré).
   Les préférés sont ceux de revenus.js (load('favs').pkm, type 'dex'). Les caméos viennent de la liste de RotomAmiti
   (data/cameos.json) : son accord demande que rien de ce qui s'en sert ne soit payant. Tout reste gratuit, sans compte.
   Fichier séparé de app.js : il réutilise ses fonctions (CARDS, BYKEY, collection, CAMEOS, cimg, tile, wish…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const SHOW = 60;
  // Raretés regroupées comme les collectionneurs les nomment ; le reste (sans rareté, cartes spéciales) va dans « Hors série »
  const GROUPES = [
    ['Commune', ['Common']],
    ['Peu commune', ['Uncommon']],
    ['Rare', ['Rare', 'Holo Rare', 'Rare Holo', 'Rare Holo LV.X', 'Rare PRIME', 'LEGEND', 'Classic Collection', 'Radiant Rare', 'Amazing Rare', 'ACE SPEC Rare', 'Prism Rare']],
    ['Ultra rare', ['Ultra Rare', 'Double rare', 'Triple Rare', 'Holo Rare V', 'Holo Rare VSTAR', 'Holo Rare VMAX', 'Shiny rare V', 'Shiny rare VMAX', 'Full Art Trainer', 'Mega Attack Rare']],
    ['Illustration rare', ['Illustration rare', 'Character Rare']],
    ['SIR', ['Special illustration rare', 'Character Super Rare']],
    ['Secrète', ['Secret Rare', 'Hyper rare', 'Mega Hyper Rare', 'Black White Rare', 'Shiny rare', 'Shiny Ultra Rare', 'Futuristic Rare', 'RGB Rare', 'Pikachu Rare']],
    ['Promo', ['Promo']]
  ];
  const GR_OF = new Map(); GROUPES.forEach(([g, l], i) => l.forEach(r => GR_OF.set(r, i)));
  const HORS = GROUPES.length; // index de « Hors série »
  const groupe = c => { const g = GR_OF.get(rar(c)); return g == null ? HORS : g; };
  const EPOQUES = [['1997-99', y => y < 2000], ['2000-09', y => y < 2010], ['2010-19', y => y < 2020], ['2020-' + String(new Date().getFullYear()).slice(2), () => true]];

  const favDex = () => { const f = load('favs', {}); return (Array.isArray(f.pkm) ? f.pkm : []).filter(x => x && x.t === 'dex').map(x => String(x.v)); };
  const isFavDex = d => favDex().includes(String(d));
  const plis = () => load('compteurPli', {});
  const setPli = (k, v) => { const p = plis(); if (v) p[k] = 1; else delete p[k]; save('compteurPli', p); };

  // Les cartes d'un Pokémon : celles à son image (n° Pokédex) puis ses caméos, rangées par date de sortie
  const cache = new Map();
  function cartesDe(dex) {
    dex = String(dex);
    const k = dex + '|' + CARDS.length + '|' + (CAMEOS ? 1 : 0);
    if (cache.has(k)) return cache.get(k);
    const vus = new Set(), out = [];
    for (const c of CARDS) if (c.dex != null && String(c.dex) === dex && !vus.has(c.key)) { vus.add(c.key); out.push({ c, cam: false }); }
    if (CAMEOS) for (const key of CAMEOS.d[dex] || []) { const c = BYKEY.get(key); if (c && !vus.has(c.key)) { vus.add(c.key); out.push({ c, cam: true }); } }
    const d = x => x.c.set.date || '9999';
    out.sort((a, b) => d(a) < d(b) ? -1 : d(a) > d(b) ? 1 : (a.c.set.id < b.c.set.id ? -1 : a.c.set.id > b.c.set.id ? 1 : (parseInt(a.c.num, 10) || 0) - (parseInt(b.c.num, 10) || 0)));
    cache.set(k, out); return out;
  }
  function possede() { const s = new Set(); for (const it of collection) { const c = BYKEY.get(it.key); s.add(c ? c.key : it.key); } return s; }
  function compte(dex, have) {
    const all = cartesDe(dex); have = have || possede();
    let n = 0, cam = 0; for (const x of all) { if (have.has(x.c.key)) n++; if (x.cam) cam++; }
    return { all, have, n, total: all.length, cam };
  }
  // Les deux cartes de l'éventail : les plus chères que j'ai, sinon les plus chères de ce Pokémon
  function eventail(dex, have) {
    const own = cartesDe(dex).filter(x => !x.cam);
    const byP = l => l.slice().sort((a, b) => (price(b.c) || 0) - (price(a.c) || 0));
    const mine = byP(own.filter(x => have.has(x.c.key)));
    const pick = mine.concat(byP(own.filter(x => !have.has(x.c.key)))).slice(0, 2);
    return pick.map((x, i) => `<span class="cp-k k${i}">${cimg(x.c)}</span>`).join('');
  }
  const ensureCameos = () => { if (!CAMEOS && typeof loadCameos === 'function') loadCameos().then(() => render(true)); };

  /* ---------- Bloc « Mes Pokémon préférés » (Ma collection, accueil) ---------- */
  // encheres (accueil, revenus.js), appelée seulement bloc ouvert : les enchères de ces Pokémon, à droite sur ordinateur tant qu'il y a la place (3 Pokémon), dessous sinon
  function bloc(encheres) {
    if (!PKM) return '';
    const ds = favDex(); if (!ds.length) return '';
    ensureCameos();
    const have = possede(), ferme = !!plis().prefs;
    const items = ds.map(d => {
      const k = compte(d, have), pc = k.total ? Math.round(k.n / k.total * 100) : 0;
      return `<a class="cp-t" href="#/compteur/${encodeURIComponent(d)}"><span class="cp-pile">${eventail(d, have)}</span><span class="cp-nm">${esc(speciesName(d))}</span><span class="cp-c">${esc(F('{0} sur {1}', k.n.toLocaleString(LOCALE), k.total.toLocaleString(LOCALE))).replace(/^(\S+)/, '<b>$1</b>')}</span><span class="cp-bar"><i style="width:${pc}%"></i></span></a>`;
    }).join('');
    return `<div class="cp-prefs${ferme ? ' ferme' : encheres && ds.length <= 3 ? ' cp-duo' : ''}"><div class="cp-ph"><b>${esc(F('Mes Pokémon préférés'))}</b><button class="cp-pl" data-cp="pli" data-k="prefs" aria-expanded="${!ferme}" aria-label="${esc(ferme ? F('Déplier') : F('Replier'))}">${CHEV}</button></div>
      ${ferme ? '' : `<div class="cp-rang">${items}<a class="cp-t cp-plus" href="#/preferes"><span>+</span>${esc(F('Ajouter'))}</a></div>${encheres ? encheres() : ''}`}</div>`;
  }

  /* ---------- Recherche d'un Pokémon : ligne sous les onglets Pokémon / Caméos ---------- */
  function lienRecherche(dex) {
    if (!PKM || !dex) return '';
    const k = compte(dex), nm = speciesName(dex);
    const txt = esc(F('Tu en as {0} sur {1}', k.n.toLocaleString(LOCALE), k.total.toLocaleString(LOCALE))).replace(/(\d[\d  .,]*) (\S+) (\d[\d  .,]*)$/, '<b>$1 $2 $3</b>');
    const act = isFavDex(dex)
      ? `<a class="cp-go" href="#/compteur/${encodeURIComponent(dex)}">${esc(F('Mon compteur'))} ›</a>`
      : `<button class="cp-go" data-rev="fav" data-t="dex" data-v="${esc(String(dex))}" data-l="${esc(nm)}">${esc(F('Collectionner ce Pokémon'))}</button>`;
    // Une seule ligne dans la Recherche (11/12/2026) : « caméos compris » passe en infobulle
    return `<div class="pad"><div class="cp-lien"><span${k.cam ? ` title="${esc(F('caméos compris'))}"` : ''}>${txt}</span>${act}</div></div>`;
  }

  /* ---------- Écran #/compteur/<dex> ---------- */
  const ST = { dex: '', vue: 'tout', filtre: 'toutes', plus: false, tri: 'date' };
  const TRIS = [['date', 'date de sortie'], ['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['rare', 'rareté']];
  // Tri de la liste des cartes (le mur reste rangé par date) ; sans prix → en fin de liste
  function trier(l) {
    if (ST.tri === 'date') return l;
    const pv = x => { const p = price(x.c); return p > 0 ? p : null; };
    const parPrix = (a, b, sens) => { const pa = pv(a), pb = pv(b); if (pa == null && pb == null) return 0; if (pa == null) return 1; if (pb == null) return -1; return sens * (pb - pa); };
    const rg = x => { const g = groupe(x.c); return g === HORS ? -1 : g; };
    const m = l.map((x, i) => [x, i]);
    m.sort(([a, i], [b, j]) => (ST.tri === 'prix-' ? parPrix(a, b, 1) : ST.tri === 'prix+' ? parPrix(a, b, -1) : (rg(b) - rg(a)) || parPrix(a, b, 1)) || i - j);
    return m.map(([x]) => x);
  }
  function view(dex) {
    if (!PKM || !DB.species[dex] && !CARDS.some(c => String(c.dex) === dex)) return `<div class="top top-start">${backBtn()}<h1 class="title">${esc(F('Mes Pokémon préférés'))}</h1></div>${videRiche({ titre: esc(F('Choisis tes Pokémon préférés')), texte: esc(F('Pour chacun, on compte les cartes que tu as et celles qui te manquent, avec leur cote.')), actions: [['#/preferes', esc(F('Choisir mes préférés')), true]] })}${tabs('collection')}`;
    if (ST.dex !== dex) { ST.dex = dex; ST.vue = 'tout'; ST.filtre = 'toutes'; ST.plus = false; ST.tri = 'date'; }
    ensureCameos();
    const nm = speciesName(dex), K = compte(dex), have = K.have, P = plis();
    const nOwn = K.all.filter(x => !x.cam).length, nCam = K.cam;
    const hv = l => l.filter(x => have.has(x.c.key)).length;
    const liste = ST.vue === 'cartes' ? K.all.filter(x => !x.cam) : ST.vue === 'cameos' ? K.all.filter(x => x.cam) : K.all;
    const n = hv(liste), tot = liste.length;
    const onglet = (v, label, l) => `<button role="tab" data-cp="vue" data-v="${v}" aria-selected="${ST.vue === v}" class="${ST.vue === v ? 'on' : ''}">${esc(F(label))} <span class="num">${hv(l)}/${l.length}</span></button>`;
    const onglets = nCam ? `<div class="cp-ong" role="tablist">${onglet('tout', 'Tout', K.all)}${onglet('cartes', 'Cartes', K.all.filter(x => !x.cam))}${onglet('cameos', 'Caméos', K.all.filter(x => x.cam))}</div>` : '';
    // Le mur : une case par carte ; plus de colonnes quand le Pokémon a beaucoup de cartes (Pikachu : plus de 600)
    const cols = tot <= 100 ? 10 : Math.min(24, Math.ceil(Math.sqrt(tot * 1.1)));
    const cases = liste.map(x => {
      const on = have.has(x.c.key), t = esc(cardName(x.c) + ' · ' + setName(x.c.set) + (year(x.c.set) ? ' · ' + year(x.c.set) : ''));
      return `<a class="cp-s${x.cam ? ' cam' : ''}${on ? ' on' : ''}" href="#/carte/${encodeURIComponent(x.c.key)}" title="${t}" aria-label="${t}">${cimg(x.c).replace('decoding="async"', 'decoding="sync"')}</a>`; // sync : pas de case vide d'une image au changement d'onglet
    }).join('');
    const ans = liste.map(x => year(x.c.set)).filter(Boolean).sort();
    const tete = `<div class="cp-hero panel">
      <div class="cp-tc"><span class="cp-n num">${n.toLocaleString(LOCALE)}</span><span>${esc(nCam && ST.vue === 'tout' ? F('sur {0} cartes, dont {1} caméos', tot.toLocaleString(LOCALE), nCam) : F('sur {0} cartes', tot.toLocaleString(LOCALE)))}</span></div>
      ${onglets}
      ${tot ? `<div class="cp-mur" style="--cols:${cols}">${cases}</div>
      <div class="cp-frise"><span>${esc(ans[0] || '')}</span><span>${esc(ans[ans.length - 1] || '')}</span></div>
      <div class="cp-leg"><span><i class="l1"></i>${esc(F('Je l’ai'))}</span><span><i class="l2"></i>${esc(F('Il me manque'))}</span>${nCam ? `<span><i class="l3"></i>${esc(F('Caméo'))}</span>` : ''}</div>` : `<div class="small" style="margin-top:12px">${esc(F('Aucune carte ici.'))}</div>`}
    </div>`;
    // Par rareté et par époque : repliables, l'appli s'en souvient
    const bar = (o, t) => `<span class="cp-b"><i style="width:${t ? Math.round(o / t * 100) : 0}%"></i></span>`;
    const gr = Array.from({ length: HORS + 1 }, () => [0, 0]);
    for (const x of liste) { const g = groupe(x.c); gr[g][1]++; if (have.has(x.c.key)) gr[g][0]++; }
    const noms = GROUPES.map(g => g[0]).concat('Hors série');
    const rarH = gr.map(([o, t], i) => t ? `<div class="cp-l${o ? '' : ' zero'}"><span>${esc(F(noms[i]))}</span><span class="cp-v num"><b>${o}</b>/${t}</span>${bar(o, t)}</div>` : '').join('');
    const ep = EPOQUES.map(e => [e[0], 0, 0]).concat([['Sans date', 0, 0]]);
    for (const x of liste) { const y = +year(x.c.set); const i = y ? EPOQUES.findIndex(e => e[1](y)) : EPOQUES.length; ep[i][2]++; if (have.has(x.c.key)) ep[i][1]++; }
    const epH = ep.filter(e => e[2]).map(([l, o, t]) => `<div><span class="cp-col"><i style="height:${Math.round(o / t * 100)}%"></i></span><b class="num">${o}/${t}</b><span>${esc(F(l))}</span></div>`).join('');
    const plie = (k, titre, corps) => `<div class="panel cp-bl${P[k] ? ' ferme' : ''}"><div class="cp-bh"><h2 class="h2">${esc(F(titre))}</h2><button class="cp-pl" data-cp="pli" data-k="${k}" aria-expanded="${!P[k]}" aria-label="${esc(P[k] ? F('Déplier') : F('Replier'))}">${CHEV}</button></div>${P[k] ? '' : corps}</div>`;
    const blocs = tot ? plie('rarete', 'Par rareté', `<div class="cp-rar">${rarH}</div>`) + plie('epoque', 'Par époque', `<div class="cp-ep">${epH}</div>`) : '';
    // Toutes les cartes, avec un filtre ; les manquantes grisées
    const fl = trier(ST.filtre === 'manque' ? liste.filter(x => !have.has(x.c.key)) : ST.filtre === 'ai' ? liste.filter(x => have.has(x.c.key)) : liste);
    const shown = ST.plus ? fl : fl.slice(0, SHOW);
    window.CallItListe = { page: location.hash, cles: () => fl.map(x => x.c.key) }; // d'une carte à la suivante (carte-suivante.js)
    const grid = shown.map(x => { const on = have.has(x.c.key); let h = tile(x.c, { meta: setName(x.c.set) + (year(x.c.set) ? ' · ' + year(x.c.set) : '') }); h = h.replace('<a class="tile"', `<a class="tile cp-tile${on ? ' cp-ai' : ' cp-manque'}"`); if (x.cam) h = h.replace('<span class="nm">', `<span class="cp-cam">${esc(F('Caméo'))}</span><span class="nm">`); return h; }).join('');
    const chip = (v, l) => `<button class="chip${ST.filtre === v ? ' on' : ''}" data-cp="filtre" data-v="${v}">${esc(F(l))}</button>`;
    const manq = liste.filter(x => !have.has(x.c.key) && !wished(x.c.key)).length;
    const cartes = `<div class="panel cp-cartes"><div class="cp-bh"><h2 class="h2">${esc(F('Les cartes'))}</h2><label class="small cp-tri">${esc(F('tri :'))} <select data-cp-tri>${TRIS.map(([k, l]) => `<option value="${k}"${ST.tri === k ? ' selected' : ''}>${esc(F(l))}</option>`).join('')}</select></label></div>
      <div class="chips scroll" style="margin:6px 0 12px">${chip('toutes', 'Toutes')}${chip('manque', 'Il me manque')}${chip('ai', 'Je les ai')}</div>
      ${fl.length ? `<div class="grid cp-grid">${grid}</div>` : `<div class="small">${esc(ST.filtre === 'ai' ? F('Ajoute tes cartes à ta collection : elles apparaîtront ici.') : F('Tu les as toutes !'))}</div>`}
      ${fl.length > shown.length ? `<div style="margin-top:12px"><button class="btn" data-cp="plus">${esc(F('Voir les {0} autres', (fl.length - shown.length).toLocaleString(LOCALE)))}</button></div>` : ''}
      ${manq ? `<div class="cp-act"><button class="btn primary" data-cp="envies">${esc(F(manq > 1 ? 'Mettre les {0} manquantes en envies' : 'Mettre la manquante en envies', manq.toLocaleString(LOCALE)))}</button></div>` : ''}
      ${nCam ? `<div class="small cp-credit">${esc(F('Caméos : liste de'))} <a href="${esc((CAMEOS && CAMEOS.url) || 'https://docs.google.com/spreadsheets/d/18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY/htmlview')}" target="_blank" rel="noopener">RotomAmiti ↗</a></div>` : ''}
    </div>`;
    const top = `<div class="top">${backBtn()}<h1 class="title grow">${esc(F('Mes {0}', nm))}</h1><a class="btn small soft" href="#/preferes">${esc(F('Changer'))}</a></div>`;
    return `${top}<div class="pad cp-page"><div class="cp-gauche">${tete}${blocs}</div><div class="cp-droite">${cartes}</div></div><div style="height:20px"></div>${tabs('collection')}`;
  }

  function addEnvies(dex) {
    const nm = speciesName(dex), name = F('Mes {0}', nm), K = compte(dex);
    const liste = ST.vue === 'cartes' ? K.all.filter(x => !x.cam) : ST.vue === 'cameos' ? K.all.filter(x => x.cam) : K.all;
    let f = wish.folders.find(x => x.name === name); if (!f) { f = { id: 'f' + Date.now().toString(36), name }; wish.folders.push(f); }
    let n = 0;
    for (const x of liste) if (!K.have.has(x.c.key) && !wished(x.c.key)) { wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key: x.c.key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) }); n++; }
    saveWish(); toast(n ? F(n > 1 ? '{0} cartes ajoutées au dossier « {1} »' : '{0} carte ajoutée au dossier « {1} »', n, name) : F('Déjà dans tes envies'));
  }

  const here = () => parseHash().parts[0] === 'compteur';
  const dexOf = () => String(parseHash().parts[1] || '');
  function draw() { const d = dexOf(); app.innerHTML = view(d); app.dataset.r = 'compteur'; document.title = F('Mes {0}', speciesName(d) || 'Pokémon') + ' · CallIt!'; } // sans Pokémon choisi : « Mes Pokémon », pas « Mes »
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-cp]'); if (!b) return;
    e.preventDefault();
    const a = b.dataset.cp, y = window.scrollY;
    if (a === 'pli') { setPli(b.dataset.k, b.getAttribute('aria-expanded') === 'true'); render(true); window.scrollTo(0, y); return; }
    if (!here()) return;
    if (a === 'vue') { ST.vue = b.dataset.v; ST.plus = false; }
    else if (a === 'filtre') { ST.filtre = b.dataset.v; ST.plus = false; }
    else if (a === 'plus') ST.plus = true;
    else if (a === 'envies') { addEnvies(dexOf()); }
    const avant = a === 'vue' ? positions() : null;
    draw(); window.scrollTo(0, y);
    if (avant) glisser(avant);
  });

  /* Changement d'onglet Tout / Cartes / Caméos (11/12, Jérémie : « transitions fluides et modernes ») :
     les cases qui restent glissent vers leur nouvelle place, les nouvelles apparaissent en fondu, le fond de l'onglet glisse aussi. */
  const calme = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function positions() {
    const m = new Map();
    document.querySelectorAll('.cp-mur .cp-s').forEach(el => m.set(el.getAttribute('href'), el.getBoundingClientRect()));
    const on = document.querySelector('.cp-ong button.on'); if (on) m.set('#onglet', on.getBoundingClientRect());
    const mur = document.querySelector('.cp-hero'); if (mur) m.set('#hero', mur.getBoundingClientRect());
    return m;
  }
  function glisser(avant) {
    if (calme() || !Element.prototype.animate) return;
    const ease = 'cubic-bezier(.2,.8,.2,1)';
    let i = 0;
    // Toutes les places sont lues d'abord, puis on anime (24/12/2026) : lire et animer case par case faisait recalculer la page à
    // chaque case, un gel d'environ 1 s pour les 627 cartes de Pikachu. Les cases hors de l'écran (avant et après) ne bougent pas.
    const bas = window.innerHeight + 80, vue = r => r.bottom > -80 && r.top < bas; // hauteur lue une fois : la relire recalcule aussi la page
    [...document.querySelectorAll('.cp-mur .cp-s')].map(el => [el, avant.get(el.getAttribute('href')), el.getBoundingClientRect()]).forEach(([el, r0, r1]) => {
      if (!vue(r1) && !(r0 && vue(r0))) return;
      if (r0) {
        const dx = r0.left - r1.left, dy = r0.top - r1.top, sx = r0.width / r1.width || 1;
        if (dx || dy || sx !== 1) el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sx})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 380, easing: ease });
      } else el.animate([{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(i++ * 6, 240), easing: ease, fill: 'backwards' });
    });
    const on = document.querySelector('.cp-ong button.on'), o0 = avant.get('#onglet');
    if (on && o0) { // une pastille posée sous les onglets glisse de l'ancien au nouveau, puis s'efface
      const ong = on.parentNode, c = ong.getBoundingClientRect(), o1 = on.getBoundingClientRect();
      const p = document.createElement('span'); p.className = 'cp-pastille'; ong.prepend(p); ong.classList.add('glisse');
      const pos = r => ({ transform: `translateX(${r.left - c.left}px)`, width: r.width + 'px', top: (r.top - c.top) + 'px', height: r.height + 'px' });
      p.animate([pos(o0), pos(o1)], { duration: 320, easing: ease, fill: 'forwards' }).onfinish = () => { ong.classList.remove('glisse'); p.remove(); };
    }
    const hero = document.querySelector('.cp-hero'), h0 = avant.get('#hero');
    if (hero && h0) { const h1 = hero.getBoundingClientRect(); if (h0.height !== h1.height) hero.animate([{ height: h0.height + 'px', overflow: 'hidden' }, { height: h1.height + 'px', overflow: 'hidden' }], { duration: 380, easing: ease }); }
  }

  document.addEventListener('change', e => {
    const t = e.target.closest && e.target.closest('[data-cp-tri]'); if (!t || !here()) return; // e.target peut être le document (centrage-verifier.js)
    const y = window.scrollY; ST.tri = t.value; ST.plus = false; draw(); window.scrollTo(0, y);
  });

  window.CallItCompteur = { bloc, lienRecherche, compte };
  const baseRender = render;
  render = function (keepFocus) {
    if (DB && S.face && here()) { document.body.dataset.face = G() ? 'galerie' : 'marche'; draw(); return; }
    baseRender(keepFocus);
  };
  if (DB && S.face && here()) render();
})();
