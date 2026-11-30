/* CallIt! · « Ma salle 3D » (bêta, 28/11/2026 : « pour que les gens testent et donnent leur avis »).
   La salle de collection en 3D, ouverte depuis le menu (Mes cartes → Ma salle 3D), à l'adresse #/salle.
   - La salle est dans salle3d/ (sa page et son script d'environ 1 Mo, faits depuis la démo par faire-appli.py, voir
     apercus/galerie-3d/source) : elle tourne dans un cadre et ne se charge qu'à l'ouverture de l'écran. En quittant
     l'écran, le cadre est retiré : la 3D ne tourne pas en arrière-plan.
   - L'appli lui envoie la collection (postMessage, rien ne quitte l'appareil) : dans les cadres, les 3 cartes de la
     vitrine de l'accueil ; ses 30 cartes les plus chères à choisir pour les cadres ; ses 3 cartes gradées les plus chères ;
     un classeur par set commencé (jusqu'à 21, les plus remplis d'abord) ; ses produits de « Mes scellés » ; toutes ses
     cartes (5 000 au plus, les plus chères d'abord), pour remplir les classeurs que l'on se fait soi-même dans la salle
     (nom, couleur, format 2×2, 3×3 ou 4×3, gardés sur l'appareil comme le reste de la salle).
     Collection vide : la salle d'exemple.
   - « Donner mon avis » : table « retours » (type « idee », texte « Avis salle 3D : … »), avec l'image de la salle si on
     la joint, la taille de l'écran et le temps que la salle a mis à se construire sur cet appareil.
   - Appli téléphone : la page de la salle vient du site (callitcards.com/salle3d), dans un cadre que la politique de
     sécurité de l'appli doit accepter (frame-src, depuis le 28/11/2026). Dans les versions d'avant, l'entrée du menu
     n'apparaît pas et l'écran dit que la salle arrive avec la prochaine version.
   - Tous les jeux (29/11/2026) : une salle par jeu, chacune avec son rangement (gardé sur l'appareil). Pokémon, Magic,
     Yu-Gi-Oh! et One Piece : les images de la base du jeu (Magic : on attend leurs adresses) ; les scellés, Pokémon seulement.
     Sport : pas de base de cartes, donc mes cartes avec leur photo (sur l'appareil) et ma valeur, un classeur par sport. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const SITE = 'https://callitcards.com';
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  // Visite de la salle publique d'un autre collectionneur (« Salles », social.js) : #/salle/v/<son id>
  const visiteDe = () => { const m = /^#\/salle\/v\/([0-9a-f-]{36})/.exec(location.hash); return m ? m[1] : ''; };
  const veutPublier = () => /^#\/salle\?(.*&)?publier=1/.test(location.hash);
  const isHere = () => DB && S.face && route() === 'salle';
  const CSP = (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '';
  const CADRE_OK = !NATIF || /frame-src[^;]*https:\/\/callitcards\.com/.test(CSP);
  const ORIGINE = NATIF ? SITE : location.origin;
  const SRC = NATIF ? SITE + '/salle3d/index.html' : 'salle3d/index.html';
  window.CallItSalle = { dispo: () => CADRE_OK };

  /* ---------- Ce que la salle reçoit de la collection ---------- */
  const CATS = ['Pokémon Booster', 'Pokémon Display', 'Pokémon Theme Decks', 'Pokémon Trainer Kits', 'Pokémon Tins', 'Pokémon Elite Trainer Boxes', 'Pokémon Box Set', 'Pokémon Lot', 'Pokémon Blisters', 'PCG Set'];
  const PAS_HOLO = new Set(['', 'Common', 'Uncommon', 'Rare', 'None', 'Promo']);
  // les raretés qui brillent, jeu par jeu (Magic : mythiques et spéciales ; Yu-Gi-Oh! : super, ultra, secrètes… ; One Piece : SR, SEC, trésors, SP)
  const HOLO = { mtg: r => r === 'Mythique' || r === 'Spéciale', ygo: r => /super|ultra|secret|ghost|starlight|gold|platinum|parallel|mosaic|foil|prismatic|collector|ultimate|master|quarter/i.test(r), op: r => /super|secrète|trésor|spéciale/i.test(r),
    lor: r => /enchantée|épique|iconique|légendaire|spéciale/i.test(r), fab: r => /majestique|légendaire|fabuleuse|marvel/i.test(r), rb: r => /épique|vitrine/i.test(r),
    gun: r => /légendaire|parallèle/i.test(r), dg: r => /secrète|ultra|super/i.test(r) };
  const brille = (c, it) => (HOLO[GAME] ? HOLO[GAME](rar(c)) : !PAS_HOLO.has(rar(c))) || !!(it && it.rev); // holo, ou mon exemplaire en reverse
  // teinte des pochettes (types d'énergie Pokémon) : Magic par couleur, Yu-Gi-Oh! magie/monstre/piège ; One Piece sans teinte
  const TEINTE = { mtg: [6, 1, 4, 3, 0, 9, 8, 7], ygo: [0, 6, 2] };
  const teinte = c => { if (c.t == null) return -1; if (PKM) return c.t; const t = (TEINTE[GAME] || [])[c.t]; return t == null ? -1 : t; };
  // appli téléphone : la salle vient du site, les images de nos copies (Yu-Gi-Oh!, One Piece) aussi
  const abs = u => { try { return new URL(u, NATIF ? SITE + '/' : location.href).href; } catch (e) { return ''; } };
  // les images de la carte, la meilleure d'abord (dans la langue de mon exemplaire), puis deux de secours
  const images = (c, lang, q) => imgOrder(c, lang || prefLang(c)).slice(0, 3).map(l => imgUrl(c, l, q)).filter(u => u && !/^data:/.test(u)).map(abs).filter(Boolean);
  let compte = null; // pour l'avis : combien de cartes, de sets, de gradées et de scellés

  function scelles() {
    if (!PKM || !SEALED || !sealedCol.length) return [];
    return sealedCol.map(s => {
      const x = SEALED.byId.get(s.pid); if (!x) return null;
      const st = sealSet(x);
      return { id: String(s.id), pid: +s.pid || 0, nom: x.name, cat: CATS.indexOf(x.cat), ext: st ? String(st.id) : '', extNom: st ? setName(st) : '', serie: st ? st.serie || '' : '', qte: Math.max(1, +s.qty || 1) };
    }).filter(Boolean);
  }
  function donnees(sport) {
    const cfg = vtCfg(), items = vtItems(), sc = scelles();
    const D = { jeu: GAME, neon: { texte: cfg.neon || '', couleur: cfg.couleur, police: cfg.ecriture }, mur: cfg.mur };
    if (sport) return donneesSport(D, cfg, sport);
    compte = { cartes: items.length, sets: 0, gradees: 0, scelles: sc.length };
    if (!items.length && !sc.length) return Object.assign(D, { vide: true });
    const fiche = x => ({ id: x.it.id, nom: cardName(x.c), detail: setName(x.c.set) + ' · ' + numLabel(x.c), holo: brille(x.c, x.it), urls: images(x.c, x.it.lang, 'high'), petite: images(x.c, x.it.lang, 'low')[0] || '' });
    const mur = vtPicks(cfg, items), choix = items.slice(0, 30);
    for (const x of mur) if (!choix.includes(x)) choix.push(x);
    const grad = items.filter(x => x.it.grader);
    const gradees = grad.slice(0, 3).map(x => ({ id: x.it.id, nom: cardName(x.c), serie: setName(x.c.set), note: x.it.grade == null ? '' : String(x.it.grade), societe: x.it.grader === 'Autre' ? '' : x.it.grader, holo: brille(x.c, x.it), urls: images(x.c, x.it.lang, 'high') }));
    // un classeur par set commencé : chaque carte du set, possédée (avec son image) ou non (son numéro, son nom, sa cote)
    const sets = new Map();
    for (const x of items) {
      let g = sets.get(x.c.s); if (!g) sets.set(x.c.s, g = { c: x.c, a: new Map(), v: 0 });
      if (!g.a.has(x.c.key)) g.a.set(x.c.key, x.it);
      g.v += x.v;
    }
    const classeurs = [...sets.values()].sort((a, b) => b.a.size - a.a.size || b.v - a.v).slice(0, 21).map(g => {
      const st = g.c.set, all = setCards(g.c).all;
      return {
        cle: String(st.id), titre: setName(st), set: setName(st), total: st.count || all.length, possede: g.a.size,
        cartes: all.map(c => { const it = g.a.get(c.key), p = price(c) || 0; return [String(c.num), cardName(c), p, teinte(c), brille(c, it) ? 1 : 0, it ? 1 : 0, it ? images(c, it.lang, 'low')[0] || '' : '', p ? eur(p) : '']; })
      };
    });
    // toutes ses cartes, pour ses classeurs à soi : [id, nom, set, numéro, cartes du set, cote, prix affiché, type, brillante, image, clé]
    // (la valeur en euros : x.v est déjà dans la monnaie de l'utilisateur, eur() le convertirait une 2e fois)
    const possedees = items.slice(0, 5000).map(x => { const st = x.c.set, e = (ownValue(x.it, x.c) || {}).v || 0; return [String(x.it.id), cardName(x.c), st ? setName(st) : '', String(x.c.num), (st && st.count) || '', e, e ? eur(e) : '', teinte(x.c), brille(x.c, x.it) ? 1 : 0, images(x.c, x.it.lang, 'low')[0] || '', x.c.key]; });
    Object.assign(compte, { sets: sets.size, gradees: grad.length });
    // recherche : la salle peut chercher dans toute la base (onglet « Toutes les cartes ») ; offres : elle peut demander la fenêtre
    // « Voir les offres » d'une carte qu'on n'a pas (classeurs à soi)
    return Object.assign(D, { recherche: typeof searchCards === 'function', cartes: choix.map(fiche), murCartes: mur.map(x => x.it.id), gradees, classeurs, scelles: sc, possedees, offres: true });
  }
  // Cartes de sport (sport.js) : [{ it, nom, ligne, sport, v (ma valeur en euros), photo }], la plus chère d'abord.
  // Une parallèle, un autographe ou un patch brille ; un classeur par sport, avec seulement les cartes que j'ai.
  function donneesSport(D, cfg, liste) {
    const items = liste.slice().sort((a, b) => b.v - a.v), luit = x => !!(x.it.par || x.it.auto === true || x.it.patch === true);
    compte = { cartes: items.length, sets: 0, gradees: 0, scelles: 0 };
    if (!items.length) return Object.assign(D, { vide: true });
    const urls = x => (x.photo ? [x.photo] : []);
    const fiche = x => ({ id: x.it.id, nom: x.nom, detail: x.ligne, holo: luit(x), urls: urls(x), petite: x.photo || '' });
    const mur = vtPicks(cfg, items), choix = items.slice(0, 30);
    for (const x of mur) if (!choix.includes(x)) choix.push(x);
    const grad = items.filter(x => x.it.grader);
    const gradees = grad.slice(0, 3).map(x => ({ id: x.it.id, nom: x.nom, serie: x.ligne, note: x.it.grade == null ? '' : String(x.it.grade), societe: x.it.grader === 'Autre' ? '' : String(x.it.grader), holo: luit(x), urls: urls(x) }));
    const parSport = new Map();
    for (const x of items) { const k = x.sport || tr('Sport'); if (!parSport.has(k)) parSport.set(k, []); parSport.get(k).push(x); }
    const classeurs = [...parSport.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 21).map(([nom, l], i) => ({
      cle: 'sport-' + i, titre: nom, set: nom, total: '', possede: l.length, // pas de « 12/5 » : un classeur de sport n'a pas de total de set
      cartes: l.map(x => [String(x.it.num || '').replace(/^#/, ''), x.nom, x.v || 0, -1, luit(x) ? 1 : 0, 1, x.photo || '', x.v ? eur(x.v) : ''])
    }));
    const possedees = items.slice(0, 5000).map(x => [String(x.it.id), x.nom, x.sport || '', String(x.it.num || '').replace(/^#/, ''), '', x.v || 0, x.v ? eur(x.v) : '', -1, luit(x) ? 1 : 0, x.photo || '']);
    Object.assign(compte, { sets: parSport.size, gradees: grad.length });
    return Object.assign(D, { cartes: choix.map(fiche), murCartes: mur.map(x => x.it.id), gradees, classeurs, scelles: [], possedees });
  }

  /* ---------- L'écran ---------- */
  let root = null, cadre = null, pret = false, D = null, attente = 0, photoCb = null, etatCb = null, visite = null, publie = false;
  const entete = () => visite ? `<div class="top sl-top">${backBtn()}<h1 class="title">${esc(visite.pseudo ? F('Salle de {0}', visite.pseudo) : tr('Salle 3D'))}</h1>${visite.pseudo ? `<a class="btn small primary sl-avis" href="#/salles/u/${esc(visite.uid)}">${esc(tr('Profil'))}</a>` : ''}</div>`
    : `<div class="top sl-top">${backBtn()}<h1 class="title">${esc(tr('Ma salle 3D'))}</h1><span class="sl-beta">${esc(tr('Bêta'))}</span>${CADRE_OK
    ? `<button class="btn small primary sl-avis" data-sl="avis"><span class="sl-long">${esc(tr('Donner mon avis'))}</span><span class="sl-court">${esc(UI === 'fr' ? 'Mon avis' : tr('Avis'))}</span></button>` : ''}</div>`;
  const message = k => k === 'appli'
    ? `<div class="sl-msg"><p>${esc(tr('La salle 3D arrive avec la prochaine version de l’appli. Tu peux déjà l’essayer sur callitcards.com.'))}</p><a class="btn" href="${SITE}/#/salle" target="_blank" rel="noopener">${esc(tr('Ouvrir callitcards.com'))}</a></div>`
    : `<div class="sl-msg"><p>${esc(tr('La salle ne s’est pas ouverte. Vérifie ta connexion, puis réessaie.'))}</p><button class="btn" data-sl="encore">${esc(tr('Réessayer'))}</button></div>`;

  function quitter() {
    clearTimeout(attente); attente = 0;
    if (root) root.remove();
    root = cadre = null; pret = false; D = null; photoCb = null; etatCb = null; visite = null; publie = false;
    document.body.classList.remove('sl-on');
    if (typeof applyTheme === 'function') applyTheme(); // la barre du navigateur reprend la couleur du thème
  }
  function monter() {
    quitter();
    app.innerHTML = `<div class="sl">${entete()}<div class="sl-cadre">${CADRE_OK ? `<iframe src="${esc(SRC)}" title="${esc(tr('Ma salle 3D'))}" allow="fullscreen"></iframe>` : message('appli')}</div></div>`;
    root = app.querySelector('.sl'); cadre = root.querySelector('iframe');
    document.body.classList.add('sl-on');
    // pendant la visite, la barre du navigateur prend la couleur de la salle (comme l'en-tête)
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = '#0e100f';
    if (!cadre) return;
    // la page de la salle dit « prête » dès qu'elle est lue (avant son gros script) : sans nouvelles, c'est le réseau
    attente = setTimeout(() => { if (!pret && root) { cadre = null; root.querySelector('.sl-cadre').innerHTML = message('reseau'); } }, 20000);
    preparer(cadre);
  }
  async function preparer(moi) {
    // Visite : la salle publiée (son état et ses données, sans aucun prix) vient de Supabase, pas de ma collection
    const uid = visiteDe();
    if (uid) {
      try {
        const c = await supa(); if (!c) throw new Error('hors ligne');
        const [sa, pr] = await Promise.all([c.from('sl_salles').select('etat,donnees,vignette').eq('user_id', uid).maybeSingle(), c.from('sl_profils').select('pseudo').eq('user_id', uid).maybeSingle()]);
        if (cadre !== moi) return;
        if (!sa.data) { quitter(); app.innerHTML = `<div class="sl">${backBtn ? `<div class="top sl-top">${backBtn()}</div>` : ''}<div class="sl-cadre">${`<div class="sl-msg"><p>${esc(tr('Cette salle n’est plus publique.'))}</p><a class="btn" href="#/salles">${esc(tr('Retour au Social'))}</a></div>`}</div></div>`; return; }
        visite = { uid, pseudo: pr.data && pr.data.pseudo, etat: sa.data.etat, donnees: sa.data.donnees, vignette: sa.data.vignette };
        root.querySelector('.top').outerHTML = entete();
      } catch (e) { if (cadre === moi) { clearTimeout(attente); root.querySelector('.sl-cadre').innerHTML = message('reseau'); cadre = null; } return; }
      D = visite.donnees; envoyer(); return;
    }
    if (PKM && sealedCol.length && !SEALED) { try { await loadSealed(); } catch (e) { /* sans les scellés */ } }
    // Magic : les adresses des images arrivent juste après l'ouverture du jeu ; sport : les photos sur l'appareil
    if (!PKM && GAME !== 'sport' && typeof imagesPretes === 'function') { try { await imagesPretes(); } catch (e) { /* sans images */ } }
    let sport = null;
    if (GAME === 'sport') { try { sport = window.CallItSport && CallItSport.salle ? await CallItSport.salle({ dataUrl: NATIF }) : []; } catch (e) { console.error(e); sport = []; } }
    if (cadre !== moi) return; // écran quitté entre-temps
    try { D = donnees(sport); } catch (e) { console.error(e); D = { vide: true }; }
    envoyer();
  }
  // une fois par « prête » : si la page de la salle se recharge, elle reçoit de nouveau la collection
  let saitVisiter = false, montee = null; // la salle chargée connaît la visite (elle l'a dit dans « prête »)
  function envoyer() {
    if (!pret || !D || !cadre || !cadre.contentWindow) return;
    pret = false;
    if (visite) {
      // Une salle d'avant la visite (sans { visite: true }) écrirait dans le localStorage du visiteur : on montre la vignette
      if (!saitVisiter) { clearTimeout(attente); const v = window.CallItSalles && CallItSalles.PHOTO_URL(visite.vignette);
        root.querySelector('.sl-cadre').innerHTML = `<div class="sl-msg">${v ? `<img class="sl-vign" src="${esc(v)}" alt="">` : ''}<p>${esc(tr('La visite en 3D arrive très bientôt. Voici sa salle en image.'))}</p></div>`; cadre = null; return; }
      try { cadre.contentWindow.postMessage({ type: 'callit-salle-visite', etat: visite.etat || null, donnees: D }, ORIGINE); } catch (e) { console.error(e); }
      return;
    }
    try { cadre.contentWindow.postMessage({ type: 'callit-salle-donnees', donnees: D }, ORIGINE); } catch (e) { console.error(e); }
    if (veutPublier() && !publie) { publie = true; setTimeout(publier, 2500); }
  }
  addEventListener('message', e => {
    if (!cadre || e.source !== cadre.contentWindow || e.origin !== ORIGINE) return;
    const m = e.data || {};
    if (m.type === 'callit-salle-pret') { pret = true; saitVisiter = !!m.visite; clearTimeout(attente); envoyer(); }
    else if (m.type === 'callit-salle-photo' && photoCb) photoCb(m);
    else if (m.type === 'callit-salle-etat' && etatCb) etatCb(m);
    else if (m.type === 'callit-salle-recherche' && !visite) chercher(m);
    else if (m.type === 'callit-salle-photos-demande') photosPretees();
    else if (m.type === 'callit-salle-partager' && !visite) partager(m);
    // une carte qu'on n'a pas, dans un classeur à soi : la fenêtre « Voir les offres » s'ouvre par-dessus la salle
    else if (m.type === 'callit-salle-offres' && !visite && typeof m.cle === 'string' && BYKEY.has(m.cle) && typeof openCmSheet === 'function') openCmSheet(m.cle);
  });

  /* ---------- Photos de boîtes prêtées entre joueurs (29/11/2026) ----------
     Aucune source d'images ne permet d'habiller une boîte 3D avec une photo officielle : les joueurs prêtent la leur.
     Dans la fiche d'une boîte de la salle, on coche « J'accepte que CallIt! montre ma photo aux autres », la photo (face avant
     redressée, 720 px au plus) part dans le stockage « scelles » et la table photos_scelles, en attente. L'équipe CallIt! la
     vérifie (#/salles/moderation : la bonne boîte, ni visage ni reflet), puis tous ceux qui ont ce produit la voient sur
     leur boîte (sauf s'ils ont mis la leur). La salle ne reçoit que des images déjà chargées (data:), jamais une adresse. */
  const PHOTO_SC = p => /^[0-9a-f-]{36}\/[a-z0-9-]{6,60}\.jpg$/.test(p || '') ? `${SUPA.url}/storage/v1/object/public/scelles/${p}` : '';
  const enData = u => fetch(u).then(r => r.ok ? r.blob() : null).then(b => !b || b.size > 500000 ? '' : new Promise(ok => { const f = new FileReader(); f.onload = () => ok(String(f.result).replace(/^data:[^;,]*/, 'data:image/jpeg')); f.onerror = () => ok(''); f.readAsDataURL(b); })).catch(() => '');
  const posterSalle = m => { try { if (cadre && cadre.contentWindow) cadre.contentWindow.postMessage(m, ORIGINE); } catch (e) { /* écran quitté */ } };
  async function photosPretees() {
    const moi = cadre, sc = (D && D.scelles) || [], parPid = new Map();
    for (const x of sc) { const p = +x.pid; if (p > 0) { if (!parPid.has(p)) parPid.set(p, []); parPid.get(p).push(String(x.id)); } }
    const partage = !visite && !!D && !D.vide && PKM;
    const vide = () => posterSalle({ type: 'callit-salle-scelles-photos', photos: {}, miennes: {}, partage });
    if (!parPid.size) return vide();
    let lignes = [];
    try { const c = await supa(); if (!c) return vide(); const { data, error } = await c.from('photos_scelles').select('pid,photo,statut,user_id,decide').in('pid', [...parPid.keys()].slice(0, 200)); if (error) throw error; lignes = data || []; }
    catch (e) { return vide(); }
    const mien = !visite && me ? me.id : '', photos = {}, miennes = {}, choisie = new Map();
    // pour chaque produit : la photo acceptée la plus récente (la mienne aussi : sur un autre appareil, je ne l'ai pas)
    for (const l of lignes.slice().sort((a, b) => String(b.decide || '').localeCompare(String(a.decide || '')))) {
      if (mien && l.user_id === mien) for (const id of parPid.get(+l.pid) || []) miennes[id] = l.statut;
      if (l.statut === 'ok' && !choisie.has(+l.pid) && PHOTO_SC(l.photo)) choisie.set(+l.pid, PHOTO_SC(l.photo));
    }
    await Promise.all([...choisie].map(async ([pid, u]) => { const d = await enData(u); if (d) for (const id of parPid.get(pid) || []) photos[id] = d; }));
    if (cadre === moi) posterSalle({ type: 'callit-salle-scelles-photos', photos, miennes, partage });
  }
  async function partager(m) {
    const id = String(m.id || ''), rep = r => posterSalle({ type: 'callit-salle-partager', id, ...r });
    const s = sealedCol.find(x => String(x.id) === id), pid = s ? +s.pid || 0 : 0;
    if (!pid) return rep({ erreur: 'produit' });
    if (!me) return rep({ erreur: 'compte' });
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      // une photo par produit et par joueur : l'ancienne s'en va
      const { data: old } = await c.from('photos_scelles').select('id,photo').eq('user_id', me.id).eq('pid', pid);
      if (old && old.length) {
        await c.storage.from('scelles').remove(old.map(o => o.photo).filter(p => PHOTO_SC(p)));
        const { error } = await c.from('photos_scelles').delete().eq('user_id', me.id).eq('pid', pid); if (error) throw error;
      }
      if (!m.oui) return rep({ statut: '' });
      if (typeof m.img !== 'string' || !/^data:image\/jpeg;base64,/.test(m.img)) return rep({ erreur: 'image' });
      const b = dataBlob(m.img); if (b.size > 400000) return rep({ erreur: 'image' });
      const nom = `${me.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await c.storage.from('scelles').upload(nom, b, { contentType: 'image/jpeg', upsert: false }); if (up.error) throw up.error;
      const { error } = await c.from('photos_scelles').insert({ pid, photo: nom }); if (error) { c.storage.from('scelles').remove([nom]).catch(() => null); throw error; }
      rep({ statut: 'attente' });
    } catch (e) { console.error(e); rep({ erreur: 'reseau' }); }
  }
  window.CallItSalle.PHOTO_SC = PHOTO_SC;

  /* ---------- Classeurs à soi : « Toutes les cartes » (28/11/2026) ----------
     La salle n'a pas la base des cartes : elle demande, l'appli répond au format de « possedees », id = clé de la carte.
     Une carte qu'on n'a pas garde sa ☆ côté salle (visible par le propriétaire seulement) et ne compte dans aucun total. */
  function chercher(m) {
    const q = String(m.q || '').slice(0, 80), max = Math.min(200, Math.max(1, +m.max || 60));
    let cartes = [];
    try {
      const l = q.trim().length >= 2 && typeof searchCards === 'function' ? searchCards(new URLSearchParams({ q })) || [] : [];
      cartes = l.slice(0, max).map(c => { const st = c.set, p = price(c) || 0; return [c.key, cardName(c), st ? setName(st) : '', String(c.num), (st && st.count) || '', p, p ? eur(p) : '', (typeof teinte === 'function' ? teinte(c) : c.t) == null ? -1 : (typeof teinte === 'function' ? teinte(c) : c.t), brille(c, null) ? 1 : 0, images(c, null, 'low')[0] || '']; });
    } catch (e) { console.error(e); }
    try { cadre.contentWindow.postMessage({ type: 'callit-salle-recherche', q, cartes }, ORIGINE); } catch (e) { /* écran quitté */ }
  }

  /* ---------- Publier ma salle dans « Salles » (social.js) ----------
     Ouvert depuis Salles (#/salle?publier=1). On envoie : la vignette (ce que l'on voit), l'état de la salle (rangement,
     néon, murs, classeurs à soi ; sans les photos des boîtes) et ses données SANS AUCUN PRIX. Rien n'est public avant « Publier ». */
  function etatSalle() {
    return new Promise(ok => {
      if (!cadre || !cadre.contentWindow) return ok(null);
      const t = setTimeout(() => { etatCb = null; ok(null); }, 3000);
      etatCb = m => { clearTimeout(t); etatCb = null; ok(m.etat || null); };
      try { cadre.contentWindow.postMessage({ type: 'callit-salle-etat' }, ORIGINE); } catch (e) { clearTimeout(t); etatCb = null; ok(null); }
    });
  }
  function sansPrix(d, etat) {
    // ni prix, ni photos de l'appareil (adresses data: et blob:, comme les photos de cartes de sport) : rien de privé ne part
    const x = JSON.parse(JSON.stringify(d || {}, (k, v) => typeof v === 'string' && /^(data|blob):/i.test(v) ? '' : v));
    delete x.recherche; delete x.offres; // la visite ne cherche rien et n'ouvre aucune offre
    (x.classeurs || []).forEach(k => { (k.cartes || []).forEach(c => { c[2] = 0; c[7] = ''; }); });
    if (Array.isArray(x.possedees)) {
      // seulement les cartes rangées dans ses classeurs à soi (les autres ne servent pas à la visite)
      const dans = JSON.stringify((etat && etat.appli && etat.appli.mesClasseurs) || []);
      x.possedees = x.possedees.filter(c => dans.includes(JSON.stringify(String(c[0])))).map(c => { c = c.slice(); c[5] = 0; c[6] = ''; return c; });
    }
    return x;
  }
  async function publier() {
    if (!root || !cadre || !window.CallItSalles) return;
    if (!(await CallItSalles.pret())) return;
    let photo = await photoSalle();
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(tr('Publier ma salle'))}</b>
    ${photo && photo.img ? `<img src="${photo.img}" alt="" class="sl-pub-img">` : ''}
    <p class="small" style="margin:0">${esc(tr('Les autres pourront la visiter et feuilleter tes classeurs, sans rien changer. Aucun prix n’est montré. Place la vue comme tu veux avant de publier : c’est l’image du fil.'))}</p>
    <textarea class="fld" name="t" rows="2" maxlength="500" placeholder="${esc(tr('Un mot ? (facultatif)'))}"></textarea>
    <div class="sl-pub-err small" role="alert"></div>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(tr('Plus tard'))}</button><button class="btn primary" value="ok">${esc(tr('Publier'))}</button></div></form>`;
    document.body.appendChild(d);
    const err = m => { d.querySelector('.sl-pub-err').textContent = m; };
    d.querySelector('form').addEventListener('submit', async e => {
      if (!e.submitter || e.submitter.value !== 'ok') return; e.preventDefault();
      const t = d.querySelector('[name=t]').value.trim();
      if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?:\/\/|www\./i.test(t) || /\+?\d{8,}/.test(t.replace(/[\s.\-()/]/g, ''))) return err(tr('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.'));
      e.submitter.disabled = true; err(tr('Envoi…'));
      try {
        const c = await CallItSalles.client(), etat = await etatSalle();
        let vignette = null;
        if (!photo || !photo.img) photo = await photoSalle(); // la salle n'était pas encore prête à l'ouverture de la feuille
        if (!photo || !photo.img) { e.submitter.disabled = false; return err(tr('La salle se construit encore : réessaie dans quelques secondes.')); }
        vignette = await CallItSalles.envoyerPhoto(await CallItSalles.redessiner(photo.img, 1280, 16 / 9));
        const { error } = await c.from('sl_salles').upsert({ user_id: me.id, etat, donnees: sansPrix(D, etat), vignette, maj: new Date().toISOString() });
        if (error) throw error;
        const r = await c.from('sl_posts').insert({ kind: 'salle', texte: t || null }).select('id').single();
        if (r.error) throw r.error;
        d.close(); toast(tr('Ta salle est publique !')); location.hash = '#/salles';
      } catch (er) { e.submitter.disabled = false; err(tr('Envoi impossible. Réessaie plus tard.')); }
    });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }

  /* ---------- Donner mon avis ---------- */
  // l'image de ce que l'on voit dans la salle, et le temps qu'elle a mis à se construire
  function photoSalle() {
    return new Promise(ok => {
      if (!cadre || !cadre.contentWindow) return ok(null);
      const t = setTimeout(() => { photoCb = null; ok(null); }, 5000);
      photoCb = m => { clearTimeout(t); photoCb = null; ok(m); };
      try { cadre.contentWindow.postMessage({ type: 'callit-salle-photo' }, ORIGINE); } catch (e) { clearTimeout(t); photoCb = null; ok(null); }
    });
  }
  const dataBlob = u => { const [h, b] = u.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: (/:(.*?);/.exec(h) || [])[1] || 'image/jpeg' }); };
  const NOTES = [['adore', 'J’adore', 'j’adore'], ['pasmal', 'Pas mal', 'pas mal'], ['bof', 'Bof', 'bof']];
  function avis() {
    const d = document.createElement('dialog'); d.className = 'sheet';
    let note = '', texte = '', joindre = true, photo = null;
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(tr('Ton avis sur la salle 3D'))}</b>
    <p class="small" style="margin:0">${esc(tr('Elle est encore en test : dis-nous ce qui te plaît, ce qui manque ou ce qui ne marche pas.'))}</p>
    <div class="face" role="group" style="align-self:flex-start;flex-wrap:wrap">${NOTES.map(([k, l]) => `<button type="button" data-sn="${k}" aria-pressed="false">${esc(tr(l))}</button>`).join('')}</div>
    <textarea name="t" class="fld" rows="4" maxlength="2500" aria-label="${esc(tr('Ton avis sur la salle 3D'))}" placeholder="${esc(tr('Ce qui te plaît, ce qui manque, ce qui ne marche pas…'))}"></textarea>
    <div class="sl-joindre-zone"></div>
    <div class="small">${esc(tr('Ne mets pas d’informations personnelles.'))}</div>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(tr('Annuler'))}</button><button class="btn primary" value="ok">${esc(tr('Envoyer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('input', e => { if (e.target.name === 't') texte = e.target.value; });
    d.addEventListener('change', e => { if (e.target.name === 'photo') joindre = e.target.checked; });
    d.addEventListener('click', e => {
      const b = e.target.closest('button[data-sn]'); if (!b) return;
      note = note === b.dataset.sn ? '' : b.dataset.sn;
      d.querySelectorAll('button[data-sn]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.sn === note)));
    });
    // rien d'écrit ni de choisi : on reste sur la feuille
    d.addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'ok' && !texte.trim() && !note) { e.preventDefault(); d.querySelector('textarea').focus(); } });
    d.addEventListener('close', async () => {
      const t = texte.trim(); d.remove();
      if (d.returnValue !== 'ok' || (!t && !note)) return;
      const n = compte || {}, s = photo && photo.prete ? (photo.prete / 1000).toFixed(1).replace('.', ',') : '';
      const infos = [s ? `salle prête en ${s} s` : '', `écran ${innerWidth}×${innerHeight}`,
        n.cartes || n.scelles ? `${n.cartes} cartes, ${n.sets} sets, ${n.gradees} gradées, ${n.scelles} scellés` : 'collection vide (salle d’exemple)'].filter(Boolean).join(' · ');
      const res = [`Avis salle 3D : ${(NOTES.find(x => x[0] === note) || [])[2] || '-'}`, t, infos].filter(Boolean).join('\n');
      let shot = '';
      if (joindre && photo && photo.img) {
        shot = photo.img.length < 450000 ? photo.img : '';
        if (!shot) { try { shot = await shrinkShot(dataBlob(photo.img)); } catch (er) { shot = ''; } }
      }
      try {
        const c = await supa(); if (!c) throw new Error('hors ligne');
        const { error } = await c.from('retours').insert({ kind: 'idee', texte: res.slice(0, 3000), capture: shot || null, page: '#/salle avis', langue: UI, appareil: navigator.userAgent.slice(0, 300) });
        if (error) throw error;
        toast(tr('Merci, c’est bien reçu !'));
      } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
    });
    d.showModal();
    // l'image jointe s'affiche dans la feuille dès qu'elle arrive : on voit ce qui part
    photoSalle().then(m => {
      photo = m; const z = d.open && d.querySelector('.sl-joindre-zone');
      if (!z || !m || !m.img || !/^data:image\/jpeg;base64,/.test(m.img)) return;
      z.innerHTML = `<label class="row sl-joindre"><input type="checkbox" name="photo" checked><img src="${m.img}" alt="" class="sl-mini"><span>${esc(tr('Joindre cette image de la salle'))}</span></label>`;
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sl]'); if (!b || !root || !root.contains(b)) return;
    if (b.dataset.sl === 'avis') avis();
    else if (b.dataset.sl === 'encore') monter();
  });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  let jeuMonte = '';
  render = function (keepFocus) {
    if (isHere()) {
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      document.title = (visiteDe() ? tr('Salle 3D') : tr('Ma salle 3D')) + ' · CallIt!';
      // déjà ouverte (un autre écran a demandé à se redessiner) ; un autre jeu choisi ou une autre salle visitée : on remonte
      if (root && app.contains(root) && jeuMonte === GAME && montee === visiteDe()) return;
      jeuMonte = GAME; montee = visiteDe();
      monter();
      return;
    }
    if (root) quitter();
    baseRender(keepFocus);
  };
  if (isHere()) render();
})();
