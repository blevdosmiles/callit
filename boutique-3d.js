/* CallIt! · « Boutique 3D » (#/boutique-3d, 23/12/2026, Jérémie : « la salle 3D pour faire les ventes des produits un peu
   comparatif market place »). Une boutique où l'on regarde les produits scellés en rayon, avec leur vraie photo et leur cote ;
   on en prend un en main, et la fiche dit où l'acheter (ou-acheter.js). CallIt! ne vend rien : chaque ligne mène chez le vendeur.
   - La pièce est dans boutique3d/ (sources et outils dans outils/boutique-3d/). Elle tourne dans un cadre, qui ne se charge qu'à
     l'ouverture de l'écran et qui est retiré quand on le quitte. Ce qui est posé en rayon vient de boutique3d/rayons.json
     (outils/boutique-3d/rayons.mjs, à relancer quand une extension sort).
   - L'appli lui envoie les noms et les prix, dans la langue et la monnaie de l'utilisateur ; elle répond quel produit est touché.
   - Le bouton retour du téléphone ferme d'abord la fiche. #/boutique-3d?p=<produit Cardmarket> ouvre la boutique sur ce produit.
   - Appli téléphone : la page vient du site, comme la salle 3D. Pokémon seulement (les scellés des autres jeux n'ont pas de photo). */
(function () {
  'use strict';
  if (typeof render !== 'function' || !window.CallItOuAcheter) return;

  const SITE = 'https://callitcards.com', CSP = (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '';
  const CADRE_OK = !NATIF || /frame-src[^;]*https:\/\/callitcards\.com/.test(CSP), ORIGINE = NATIF ? SITE : location.origin, SRC = (NATIF ? SITE + '/' : '') + 'boutique3d/index.html';
  const isHere = () => DB && S.face && /^#\/?boutique-3d(?=$|[/?])/.test(location.hash);
  const demande = () => (/[?&]p=(\d+)/.exec(location.hash) || [])[1] || '';
  const large = () => matchMedia('(min-width: 760px)').matches, DOUX = 'cubic-bezier(.2, .8, .2, 1)';
  window.CallItBoutique3D = { dispo: () => CADRE_OK && PKM };

  let root = null, cadre = null, attente = 0, la = false, pid = '', dessins = new Set(), fiche = null, marque = false, ouverte = false;
  const dire = (type, x) => { if (cadre && cadre.contentWindow) try { cadre.contentWindow.postMessage({ type: 'callit-boutique-' + type, ...x }, ORIGINE); } catch (e) { console.error(e); } };
  const MARQUE = '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>';
  const MESSAGES = {
    reseau: () => [tr('La boutique ne s’est pas ouverte. Vérifie ta connexion, puis réessaie.'), `<button class="btn" data-b3="encore">${esc(tr('Réessayer'))}</button>`],
    '3d': () => [tr('La 3D ne marche pas sur cet appareil. Tous les produits sont aussi dans la recherche.'), `<a class="btn" href="#/recherche?t=scelles">${esc(tr('Voir les scellés'))}</a>`],
    appli: () => [tr('La boutique 3D arrive avec la prochaine version de l’appli. Tu peux déjà l’essayer sur callitcards.com.'), `<a class="btn" href="${SITE}/#/boutique-3d" target="_blank" rel="noopener">${esc(tr('Ouvrir callitcards.com'))}</a>`],
  };
  function message(k) { clearTimeout(attente); cadre = null; const [t, b] = MESSAGES[k](); root.querySelector('.b3-scene').innerHTML = `<div class="b3-msg"><p>${esc(t)}</p>${b}</div>`; }

  function quitter() {
    clearTimeout(attente); if (root) root.remove();
    root = cadre = fiche = null; pid = ''; marque = ouverte = false; document.body.classList.remove('b3-on');
    if (typeof applyTheme === 'function') applyTheme(); // la barre du navigateur reprend la couleur du thème
  }
  function monter() {
    quitter();
    app.innerHTML = `<div class="b3"><div class="b3-scene"></div><div class="top">${backBtn()}<h1 class="title">${F('Boutique {0}', MARQUE)}</h1></div></div>`;
    marque = !!(demande() && history.state && history.state.b3); // retour depuis la fiche complète : la boutique est l'étape d'avant
    root = app.querySelector('.b3'); document.body.classList.add('b3-on'); const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = '#0b0d0c';
    if (!CADRE_OK) { message('appli'); return; }
    root.querySelector('.b3-scene').innerHTML = `<div class="b3-attente"><span class="cl-mix" style="font-size:30px"></span></div><iframe src="${esc(SRC)}" title="${esc(tr('Boutique 3D'))}" allow="fullscreen"></iframe>`;
    cadre = root.querySelector('iframe'); if (window.CallItLogoAnime) CallItLogoAnime.scan(root);
    // pas de réseau : la page du cadre finit de charger sans avoir rien dit
    const moi = cadre; la = false; moi.addEventListener('load', () => setTimeout(() => { if (cadre === moi && !la) message('reseau'); }, 1200));
    attente = setTimeout(() => { if (root) message('reseau'); }, 25000);
    loadSealed(); if (typeof loadBoites === 'function') loadBoites(); // les photos de la fiche complète
  }

  /* ---------- Ce que la pièce reçoit ---------- */
  const zoneSure = c => { const d = document.createElement('div'); d.style.cssText = `position:fixed;visibility:hidden;height:var(--safe-area-inset-${c}, env(safe-area-inset-${c}, 0px))`; root.appendChild(d); const h = d.offsetHeight; d.remove(); return h; };
  // La place prise par l'en-tête et par la fiche : le produit en main se tient au milieu de ce qui reste
  function cadrer() { if (!root) return; const h = root.querySelector('.top'); dire('cadre', { haut: h.offsetHeight - 30, sous: zoneSure('bottom'), bas: fiche && !large() ? fiche.offsetHeight : 0, droite: fiche && large() ? fiche.offsetWidth + 20 : 0 }); }
  // Deux boîtes presque pareilles côte à côte, mais pas le même prix : l'étiquette dit laquelle est laquelle (Jérémie, 23/12/2026)
  const JUMELLES = { 895577: 196, 895578: 197 }; // les deux Ultra-Premium des 30 ans : Mentali et Noctali
  const mention = x => (/pok[eé]mon center/i.test(x.name) ? 'Pokémon Center' : JUMELLES[x.id] ? speciesName(JUMELLES[x.id]) : '');
  // Trois boîtes en avant sur la table, un thème par jour, choisi par la pièce (outils/boutique-3d/rayons.mjs)
  const JOURS = { offrir: () => tr('à offrir'), nouveautes: () => tr('nouveautés'), evoli: () => speciesName(133), dracaufeu: () => speciesName(6), pikachu: () => speciesName(25), japon: () => tr('Japon'), vintage: () => tr('Vintage') };
  async function garnir(moi, pids, jour) {
    if (!SEALED) await loadSealed(); if (cadre !== moi) return; if (!SEALED) { message('reseau'); return; }
    CallItOuAcheter.preparer();
    const prix = {}, noms = {}, mentions = {}; for (const p of pids) { const x = SEALED.byId.get(+p); if (!x) continue; noms[p] = CallItOuAcheter.nom(x); const v = sPrice(x), m = mention(x); if (v) prix[p] = eur(v); if (m) mentions[p] = m; }
    const T = { entree: 'Entrée', table: 'Nouveautés', blisters: 'Blisters', displays: 'Displays', etb: 'Coffrets Dresseur d’Élite', coffrets: 'Coffrets et Tins', vintage: 'Vintage', japon: 'Japon', chine: 'Chine', avant: 'Rayon précédent', apres: 'Rayon suivant', scene: 'Boutique 3D' };
    const textes = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, tr(v)])); if (Object.hasOwn(JOURS, jour)) textes.table = tr('Aujourd’hui : {0}').replace('{0}', JOURS[jour]());
    cadrer(); if (demande()) dire('choisir', { pid: demande() }); dire('donnees', { prix, noms, mentions, langue: UI, textes });
  }
  addEventListener('message', e => {
    if (!cadre || e.source !== cadre.contentWindow || e.origin !== ORIGINE) return; const m = e.data || {}; la = true;
    if (m.type === 'callit-boutique-pret') { dessins = new Set(Array.isArray(m.dessins) ? m.dessins.map(String) : []); garnir(cadre, Array.isArray(m.pids) ? m.pids.slice(0, 1000) : [], m.theme); }
    else if (m.type === 'callit-boutique-ouverte') { clearTimeout(attente); ouverte = true; const a = root.querySelector('.b3-attente'); if (a) a.remove(); }
    else if (m.type === 'callit-boutique-produit' && /^\d+$/.test(m.pid)) prendre(m.pid);
    else if (m.type === 'callit-boutique-ferme') fermer();
    else if (m.type === 'callit-boutique-sortir') root.querySelector('[data-act="back"]').click();
    else if (m.type === 'callit-boutique-erreur') message(m.cause === '3d' ? '3d' : 'reseau');
  });

  /* ---------- La fiche du produit en main ---------- */
  const envie = x => !!wished('sealed:' + x.id);
  const contenu = x => { const p = sCote(x), plus = sealPlus(x); return `<div class="b3-tete"><div class="b3-nom"><h2>${esc(CallItOuAcheter.nom(x))}</h2>${plus ? `<p>${esc(plus)}</p>` : ''}${dessins.has(String(x.id)) ? `<p>${esc(tr('Boîte dessinée, pas encore de photo'))}</p>` : ''}${p ? `<p>${esc(tr('Cote Cardmarket'))} <b class="num">${eur(p)}</b>, ${esc(tr('toutes langues'))}</p>` : ''}</div>
      <button class="iconbtn" data-b3="fermer" aria-label="${esc(tr('Fermer'))}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    ${CallItOuAcheter.bloc(x)}
    <div class="b3-actes"><button class="btn wishbtn${envie(x) ? ' on' : ''}" data-act="heart" data-key="sealed:${x.id}" aria-pressed="${envie(x)}">${icon('heart', 18)} ${esc(tr('Envie'))}</button><a class="btn" href="#/scelle/${x.id}">${esc(tr('Fiche complète'))}</a></div>`; };
  const bouger = (el, de, a, ms) => (calmMotion() || !el.animate ? Promise.resolve() : el.animate([{ transform: de }, { transform: a }], { duration: ms, easing: DOUX, fill: 'backwards' }).finished.catch(() => {}));
  // Le contenu change de hauteur : le haut de la fiche glisse vers sa nouvelle place, le produit suit
  function changer(faire) { if (!fiche) return; const f = fiche, h = f.offsetHeight; faire(); const d = f.offsetHeight - h; if (d) { cadrer(); if (!large()) bouger(f, `translateY(${d}px)`, 'none', 260); } }
  function prendre(p) {
    const x = SEALED && SEALED.byId.get(+p); if (!x || pid === p) return; const deja = !!pid; pid = p;
    // une étape de plus dans l'historique : le bouton retour du téléphone ferme la fiche au lieu de quitter la boutique
    if (demande() !== p) { const u = '#/boutique-3d?p=' + p; if (deja) history.replaceState(history.state, '', u); else { history.pushState({ b3: 1 }, '', u); marque = true; navDepth++; } }
    if (fiche) changer(() => { fiche.innerHTML = contenu(x); });
    else {
      fiche = document.createElement('div'); fiche.className = 'b3-fiche'; fiche.setAttribute('role', 'region'); fiche.innerHTML = contenu(x); root.appendChild(fiche); cadrer();
      bouger(fiche, large() ? 'translateX(calc(100% + 20px))' : 'translateY(100%)', 'none', 420);
    }
    fiche.setAttribute('aria-label', CallItOuAcheter.nom(x)); if (typeof i18nApply === 'function') i18nApply(fiche);
    CallItOuAcheter.remplir(fiche.querySelector('.oa'), x, f => { if (pid === p) changer(f); });
  }
  function fermer(histo) { // histo : c'est déjà le bouton retour qui a changé l'adresse
    if (!pid) return; const f = fiche, y = f.dataset.y || 0; pid = ''; fiche = null; dire('fermer'); f.style.pointerEvents = 'none';
    if (calmMotion() || !f.animate) f.remove(); else f.animate([{ transform: `translateY(${y}px)` }, { transform: large() ? 'translateX(calc(100% + 24px))' : 'translateY(100%)' }], { duration: 260, easing: 'cubic-bezier(.4, 0, .7, .6)', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
    if (histo) marque = false; else if (marque) { marque = false; goingBack = true; history.back(); } else history.replaceState(null, '', '#/boutique-3d');
  }
  // Téléphone : on tire la fiche vers le bas pour reposer le produit
  let tire = null;
  document.addEventListener('pointerdown', e => { const t = fiche && !large() && e.isPrimary && e.target.closest && e.target.closest('.b3-tete'); if (t && fiche.contains(t) && !e.target.closest('button')) tire = { id: e.pointerId, y: e.clientY, t: e.timeStamp, f: fiche }; });
  document.addEventListener('pointermove', e => { if (!tire || e.pointerId !== tire.id) return; const d = Math.max(0, e.clientY - tire.y); tire.v = d / Math.max(1, e.timeStamp - tire.t); tire.d = d; tire.f.style.transform = d ? `translateY(${d}px)` : ''; });
  const relacher = e => { if (!tire || e.pointerId !== tire.id) return; const { f, d = 0, v = 0 } = tire; tire = null; f.style.transform = ''; if (f !== fiche || !d) return; if (e.type === 'pointerup' && (d > 90 || v > .55 && d > 24)) { f.dataset.y = d; fermer(); } else bouger(f, `translateY(${d}px)`, 'none', 240); };
  document.addEventListener('pointerup', relacher); document.addEventListener('pointercancel', relacher);

  // La flèche ← de l'en-tête quitte la boutique d'un coup, même quand une fiche est ouverte
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act="back"]'); if (!b || !root || !root.contains(b) || !marque) return;
    e.stopImmediatePropagation(); e.preventDefault(); marque = false; navDepth = Math.max(0, navDepth - 1);
    if (navDepth > 0) { goingBack = true; history.go(-2); } else location.hash = '#/';
  }, true);
  document.addEventListener('click', e => {
    const b = root && e.target.closest && e.target.closest('[data-b3], .b3-fiche [data-act="heart"]'); if (!b || !root.contains(b)) return;
    if (b.dataset.b3 === 'fermer') fermer(); else if (b.dataset.b3 === 'encore') monter();
    else { const x = SEALED.byId.get(+pid); if (x) setTimeout(() => { b.classList.toggle('on', envie(x)); b.setAttribute('aria-pressed', envie(x)); }, 0); } // le cœur se remplit, le bouton garde sa taille
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && root && pid && !document.querySelector('dialog[open]')) fermer(); });
  addEventListener('resize', () => { if (root) cadrer(); });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render; let versPokemon = '';
  render = function (keepFocus) {
    if (isHere()) {
      document.body.dataset.face = 'galerie'; document.title = tr('Boutique 3D') + ' · CallIt!';
      if (!PKM) { if (!versPokemon) { versPokemon = location.hash; switchGame('pkm').then(() => { const h = versPokemon; versPokemon = ''; if (PKM) location.hash = h; }); } return; }
      if (root && app.contains(root)) { const d = demande(); if (d !== pid) { if (!d) fermer(true); else if (ouverte) dire('choisir', { pid: d }); } return; }
      monter(); return;
    }
    if (root) quitter();
    baseRender(keepFocus);
  };
  if (isHere()) render();
})();
