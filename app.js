/* CallIt! · Appli web (PWA), sans dépendance. Ici, le départ : l'aiguillage des écrans (ecran, render) et le démarrage. Chargé après tous les fichiers de app/.
   Quel fichier contient quoi : LISEZMOI.md, « Plan du code ». */
'use strict';

/* Petits fichiers dont un écran a besoin pour se montrer entier : sans eux il s'affichait à moitié (« Chargement… », pas de liens de l'artiste,
   pas de caméos), puis tout descendait (25/12/2026). Lus une seule fois : l'écran d'avant reste le temps qu'ils arrivent, ms au plus.
   Une fonction par besoin : elle rend une promesse s'il manque quelque chose à l'adresse h ; les autres fichiers ajoutent les leurs (sorties.js). */
const BESOINS = [
  h => PKM && pageScelles(h) && !scellesPrets() && Promise.all([loadSealed(), loadBoites()]),
  // Un nom tapé dans l'appli n'attend pas (les caméos sont lus dès que le champ est touché) ; un lien vers une recherche, si
  h => PKM && !CAMEOS && (/^#\/(compteur\/|recherche\?(.*&)?(cameo|dex)=)/.test(h) || app.dataset.r == null && /^#\/recherche\?(.*&)?q=/.test(h)) && loadCameos(),
  h => PKM && !SEALED && /^#\/envies\b/.test(h) && wish.items.some(x => x.key.startsWith('sealed:')) && loadSealed(),
  h => !ARTLINKS && /^#\/illustrateur\//.test(h) && loadArtLinks(),
];
const besoins = (h, ms) => { const l = BESOINS.map(f => f(h)).filter(Boolean); return l.length ? Promise.race([Promise.all(l), new Promise(f => setTimeout(f, ms))]) : null; }; // null : rien ne manque
let enAttente = null; // un écran attend ses fichiers : d'ici là, l'arrivée de l'un d'eux ne le dessine pas à moitié (voir render)
// Compléments de collection.js (ajouter un set, ajout rapide après un scan, courbe de valeur). Sans ce fichier, rien ne s'affiche à leur place.
const revExtra = (k, ...a) => { try { return window.CallItRevenus && window.CallItRevenus[k] ? window.CallItRevenus[k](...a) : ''; } catch (e) { return ''; } }; // revenus.js
const colExtra = (k, ...a) => { try { return window.CallItCollection && window.CallItCollection[k] ? window.CallItCollection[k](...a) : ''; } catch (e) { return ''; } };

/* ---------- Rendu ---------- */
const app = document.getElementById('app');
/* Un seul aiguillage. Chaque fichier qui a un écran l'inscrit avec ecran(f) ; render() leur demande à chacun, le dernier inscrit d'abord :
   « c'est à toi ? ». f rend true (il a dessiné, ou il n'y a rien à dessiner : on s'arrête là), une fonction (à faire une fois l'écran
   dessiné), ou rien (pas pour lui). Personne ne répond true : dessineEcran() montre les écrans de app/. */
const ECRANS = [], ecran = f => { ECRANS.unshift(f); };
// Bienvenue d'abord, sauf pour une fiche carte, le centrage (ouverts depuis un lien partagé : on va droit au but) ou l'écran testeur
// Pages ouvertes exprès (30/11/2026) : le compte (Réglages), le scanner et ses suites passent avant Bienvenue. Avant, « Créer mon
// compte » (page du lien partagé, « Ma carte », Mes analyses) montrait Bienvenue puis l'accueil : le formulaire n'apparaissait jamais.
// Les autres pages (ex. #/scan, qui a besoin du profil) gardent Bienvenue, puis « C'est parti » y mène (wdone).
// Première visite (demande du 30/11/2026) : plus d'écrans de réglages avant l'accueil. Pokémon, Galerie, langues
// de départ (la sienne, anglais, japonais) ; tout se change dans Réglages. Les 3 visiteurs sur 4 qui partaient voient tout de suite l'accueil.
// Première ouverture (12/12/2026) : Bienvenue, Tes jeux, Tes préférés. Sauf pour une page ouverte exprès (lien partagé,
// compte, scanner…) : on va droit au but, avec Pokémon et les langues de départ, comme depuis le 30/11.
// Les liens du Social, des lives, du quiz, d'un scellé et d'une analyse vont droit au but aussi (02/01/2027 : Bienvenue puis « Tes jeux ? » avant
// la publication envoyée). Regardé avant les écrans des autres fichiers : sans S.face, ils laissaient la place à Bienvenue.
const DIRECT = ['404', 'carte', 'centrage', 'defauts', 'testeur', 'reglages', 'scanner', 'ma-carte', 'analyses', 'lives', 'quiz', 'scelle', 'partage', 'guide', 'montre'];
function toutDroit() {
  if (S.face || !DB) return;
  if (!ADR.hash && /[?&]ouvrir=centrage\b/.test(location.search)) location.replace('#/centrage'); // lien « Ouvrir dans le navigateur » de Facebook ou Instagram
  const { parts, q } = parseHash(), r = /^anal(yse|ysis)$/.test(parts[0]) ? 'centrage' : parts[0];
  if (!(DIRECT.includes(r) || (r === 'salles' && /^[pug]$/.test(parts[1]) && parts[2]) || (r === 'recherche' && (q.get('q') || q.get('set'))) || (r === 'set' && parts[1]))) return; // recherche : une carte cherchée depuis la page « Scanner une carte » (30/12/2026), un set ouvert depuis sa page Google (02/01/2027)
  presetLangs(); S.face = 'galerie'; S.langsSet = true; saveS(); applyTheme();
}
function render(keepFocus) {
  if (enAttente) return;
  toutDroit();
  const apres = []; let fait = false;
  for (const f of ECRANS) { const x = f(keepFocus); if (x === true) { fait = true; break; } if (x) apres.unshift(x); }
  if (!fait) dessineEcran(keepFocus);
  apres.forEach(f => f());
}
function dessineEcran(keepFocus) {
  if (!DB || (switching && surRecherche() && (jeuPrepare === switching || app.dataset.r === 'recherche'))) return; // le jeu suivant se prépare
  // #/analyse (nom affiché depuis le 27/11, lien court partagé, guides) = écran du centrage. On réécrit l'adresse en #/centrage :
  // les modules qui lisent l'adresse eux-mêmes (redresse.js : photo à caler) ne voyaient pas l'écran, et la photo ne faisait rien.
  if (/^#\/?(analyse|analysis)(?=$|[/?])/.test(ADR.hash)) CTR.mode = 'analyser';
  if (/^#\/?(analyse|analysis)(?=$|[/?])/.test(ADR.hash)) history.replaceState(null, '', location.pathname + location.search + ADR.hash.replace(/^#\/?(analyse|analysis)/, '#/centrage'));
  // Lien « Ouvrir dans le navigateur » depuis Facebook / Instagram (Android) : ?ouvrir=centrage, sans # (pris par l'intent)
  else if (!ADR.hash && /[?&]ouvrir=centrage\b/.test(location.search)) history.replaceState(null, '', location.pathname + '#/centrage');
  const { parts, q } = parseHash();
  // Un seul visage depuis le 11/12/2026 : qui avait choisi Marché ou Joueur passe à Galerie (les decks sont dans Ma collection > Mes decks)
  if (S.face && S.face !== 'galerie') { S.face = 'galerie'; saveS(); applyTheme(); }
  if (!S.face) { app.innerHTML = viewWelcome(); introFit(); app.dataset.r = 'bienvenue'; document.title = 'CallIt!'; return; }
  const r = parts[0] || '', dejaLa = app.dataset.r === r;
  app.dataset.r = r; delete app.dataset.apercu;
  if (r === 'carte' && ouvreJeu(jeuDeCle(parts[1]))) return;
  let html, title = 'CallIt!';
  if (r === 'recherche') { html = viewSearch(q); title = 'Recherche · CallIt!'; }
  else if (r === 'carte') { html = viewCard(parts[1], q); const c = BYKEY.get(parts[1]); if (c) title = cardName(c) + ' · CallIt!'; }
  else if (r === 'collection') { html = viewCollection(q); title = 'Ma collection · CallIt!'; }
  else if (r === 'reglages') { if (q.get('compte') || (!me && !lienCompteVu && /[?&]ref=lien-analyse\b/.test(location.search) && (lienCompteVu = true))) { acctMode = q.get('compte') === 'connecter' ? 'connecter' : 'creer'; acctVoir = true; acctInconnu = ''; history.replaceState(null, '', '#/reglages'); } html = viewSettings(); title = 'Réglages · CallIt!'; }
  else if (r === 'signaler') { history.replaceState(null, '', '#/reglages'); html = viewSettings(); title = 'Réglages · CallIt!'; setTimeout(() => openFeedback(), 60); }
  else if (r === 'langues') { html = viewLangs(); title = 'Langues · CallIt!'; }
  else if (r === 'style') { html = window.CallItStyle ? CallItStyle.vue(parts[1]) : ''; title = (window.CallItStyle ? CallItStyle.titre(parts[1]) : tr('Ton style')) + ' · CallIt!'; }
  else if (r === 'illustrateurs') { html = viewArtists(); title = 'Illustrateurs · CallIt!'; }
  else if (r === 'illustrateur') { const nm = decodeURIComponent(parts[1] || ''); html = viewArtist(nm); title = nm + ' · CallIt!'; }
  else if (r === 'envies') { html = viewWish(); title = 'Mes envies · CallIt!'; }
  else if (r === 'decks') { html = viewDecks(); title = 'Mes decks · CallIt!'; }
  else if (r === 'importer' && window.CallItImport) { html = CallItImport.view() + barreOrdi(); title = 'Importer ma collection · CallIt!'; } // import-collection.js (13/12/2026)
  else if (r === 'classeurs' && window.CallItClasseurs) { html = CallItClasseurs.view(parts[1], parts[2]); title = 'Mes classeurs · CallIt!'; } // classeurs.js (12/12/2026)
  else if (r === 'stats') { html = viewStats() + barreOrdi(); title = 'Statistiques · CallIt!'; }
  else if (r === 'messages' && window.CallItEcrire) { html = CallItEcrire.boite(parts[1]); title = 'Messages · CallIt!'; } // nous-ecrire.js (30/12/2026)
  else if (r === 'testeur') { html = viewTester(); title = 'Devenir testeur · CallIt!'; }
  else if (r === 'analyses') { if (/[?&]reprendre=/.test(ADR.hash)) avisReprendreLien(); if (q.get('garder')) { const c = q.get('garder'); history.replaceState(null, '', location.pathname + location.search + '#/analyses'); setTimeout(() => lienPrendre(c), 0); } if (q.get('avis')) { const c = q.get('avis'), i = q.get('d') || ''; history.replaceState(null, '', location.pathname + location.search + '#/analyses'); setTimeout(() => avisDirect(c, i), 0); } html = viewMesAnalyses(); title = 'Mes analyses · CallIt!'; }
  else if (r === '404') { html = viewIntrouvable(); title = 'CallIt!'; }
  else if (r === 'gratuit') { html = viewGratuit(); title = 'Pourquoi c’est gratuit ? · CallIt!'; }
  else if (r === 'confidentialite') { if (!dejaLa) { CONFID.vu = false; if (CONFID.rate) CONFID.lg = ''; } html = viewPrivacy(); title = 'Données personnelles · CallIt!'; }
  else if (r === 'scelle') { html = viewSealed(parts[1]); title = 'Produit scellé · CallIt!'; }
  else if (r === 'centrage') {
    if (q.get('partage') && 'caches' in window) { // photo reçue par « Partager → CallIt! », ou choisie sur la page « Outil de centrage » (partage=page, centrage-depot.js)
      const page = q.get('partage') === 'page';
      history.replaceState(null, '', '#/centrage');
      // Réponse express pour les groupes (reponse-express.js) : mesure toute seule puis « Copier la réponse »
      caches.open('callit-partage').then(c => c.match('photo').then(res => res && res.blob().then(b => { c.delete('photo'); const f = new File([b], 'photo.jpg', { type: b.type || 'image/jpeg' }); setTimeout(() => { if (page) { ctrRepart(); ctrPhoto(f); } else if (window.CallItExpress) CallItExpress(f); else ctrLoad(f); }, 0); }))).catch(() => {});
    }
    ctrCarteAdresse(q); html = viewCentrage(q); title = 'Centrage · CallIt!';
  }
  else if (r === 'defauts' && window.CallItDefauts) { html = CallItDefauts.vueLien(q); title = 'Défauts · CallIt!'; } // les défauts d'un lien partagé (defauts.js)
  else if (r === 'a-grader') { html = viewAGrader(); title = 'À grader ? · CallIt!'; }
  else if (r === 'indices') { html = viewIndices(); title = 'Indices de prix · CallIt!'; }
  else if (r === 'mondeck') { if (!META) loadMeta(); html = parts[1] === 'nouveau' ? viewMyDeckNew() : viewMyDeck(decodeURIComponent(parts[1] || '')); title = 'Mes decks · CallIt!'; }
  else if (r === 'deck') { html = viewDeck(decodeURIComponent(parts[1] || '')); title = 'Deck · CallIt!'; }
  else html = expiredBanner() + viewGalerieHome();
  const active = document.activeElement, garde = keepFocus || dejaLa && r === 'recherche' && active && active.id === 'q' && active.value.trim() === (q.get('q') || '').trim(), // des données arrivent alors qu'on est dans le champ : il reste le même (28/12/2026)
    typing = garde && active && (active.id === 'q' || active.id === 'aq') ? active.id : null;
  const pos = active && active.id === 'q' ? active.selectionStart : null;
  // Pendant la frappe dans une recherche (cartes ou illustrateurs), on garde le même champ (seul le reste de la page est refait) :
  // le remplacer coupait la saisie du clavier des téléphones (espace ou lettres perdus).
  const topOf = (el, root) => { while (el && el.parentNode !== root) el = el.parentNode; return el; };
  const oldBox = typing && topOf(active, app);
  let kept = false;
  if (oldBox) {
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const nq = tmp.querySelector('#' + typing), nb = nq && topOf(nq, tmp);
    if (nb) {
      const kids = [...tmp.childNodes], i = kids.indexOf(nb);
      [...app.childNodes].forEach(n => { if (n !== oldBox) n.remove(); });
      oldBox.before(...kids.slice(0, i)); oldBox.after(...kids.slice(i + 1));
      kept = true;
    }
  }
  const hadRev = new Set([...app.querySelectorAll('[data-reveal]')].map(x => x.dataset.reveal));
  if (VAG && (r !== '' || VAG.vu)) VAG = null; // seulement le premier dessin de l'accueil
  if (!kept) app.innerHTML = vagTenir(html);
  if (VAG) { VAG.vu = true; vagAvance(); }
  // Petites animations : un résultat qui apparaît (centrage, verdict « À grader ? ») se dévoile une seule fois
  app.querySelectorAll('[data-reveal]').forEach(x => { if (!hadRev.has(x.dataset.reveal)) x.classList.add('reveal'); });
  document.title = tr(title);
  if (r === 'carte' || r === 'a-grader' || r === 'scelle') loadHist(); // scellé : le relevé existe, la page restait sur « Chargement de l’historique… » (24/12/2026)
  if (r === 'indices' && !idxPret()) { window.CallItLogoAnime?.scan(app); idxPrepare(); }
  else if (r === 'indices') { if (IXFLIP && !ixPodFlip()) IXFLIP = null; if (window.idxCourbes) idxCourbes(); }
  if (r === 'indices') idxAvance();
  pokeFond(); // ne fait rien si c'est déjà prêt ou en cours
  if (r === 'carte') { loadEbay(); ficheColonne(); }
  if (r === 'scelle' && window.CallItOuAcheter) { CallItOuAcheter.fiche(); CallItOuAcheter.remplirPeses(); }
  if (r === 'recherche' && window.CallItOuAcheter) CallItOuAcheter.recherche();
  if (r === 'recherche' && window.CallItSet) CallItSet.attendus();
  if (r === 'scelle' && window.CallItSet) CallItSet.scene();
  if (r === 'recherche' && window.CallItSet) CallItSet.noms();
  if (r === 'envies') loadEbayEnvies();
  if (r === 'confidentialite' && CONFID.html && !CONFID.vu) { CONFID.vu = true; confidVers(parts[1]); }
  if (r === 'centrage') { // les proportions de la photo : l'écran des traits, et la mesure d'une e-Card
    const im = document.querySelector('#ctrwrap img, .ctr-hero-img img'), pret = () => { const a0 = CTR.asp, sc = document.getElementById('ctrscroll'); CTR.asp = im.naturalWidth / im.naturalHeight; if (sc) sc.style.aspectRatio = CTR.asp; if (CTR.type === 'ecard' && a0 !== CTR.asp) setTimeout(ctrSoft); ctrLoupe(); };
    if (im) { if (im.complete && im.naturalWidth) pret(); else im.addEventListener('load', pret); }
  }
  if (focusSearch) { focusSearch = false; const i = document.getElementById('q') || document.getElementById('spq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (keepFocus && pos != null && !kept) { const i = document.getElementById('q'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  if (r === 'reglages' && acctVoir) { acctVoir = false; acctOuvert = true; setTimeout(() => { const el = document.getElementById('compte'); if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + scrollY - 140)); }, 40); }
  if (r === '') { vtFitNeon(); keepHome(); v3dMaj(); }
  // Illustrateurs : petite nébuleuse aux couleurs de la carte du n° 1 (12/12/2026)
  const ihs = app.querySelector('.ih-in:not([data-neb])');
  if (ihs && window.CallItAttente && CallItAttente.nebuleuse) { ihs.dataset.neb = '1'; const im = ihs.querySelector('img'); try { CallItAttente.nebuleuse(ihs, ihs.querySelector('.aa-bg'), im ? im.currentSrc || im.src : null, () => ihs.isConnected, true); } catch (e) {} }
}

// Ma collection, Mes envies, Social… sont dessinés ou complétés par des fichiers lus juste après celui-ci. Affichés avant eux, ces écrans se
// montraient d'abord sans leur haut de page, puis tout descendait de 90 à 180 px (25/12/2026) : à l'ouverture, ils attendent ces fichiers
// (moins d'un dixième de seconde, une demi-seconde au plus). La fiche d'une carte, déjà à sa place, n'attend pas. L'accueil attend depuis le
// 30/12/2026 : dessiné avant ces fichiers, il l'était deux ou trois fois de suite (chacun redemande l'affichage quand il arrive après).
const fichiersLus = () => !/^#\/carte\//.test(ADR.hash) && document.readyState !== 'complete'
  ? Promise.race([new Promise(ok => document.addEventListener('DOMContentLoaded', ok, { once: true })), new Promise(ok => setTimeout(ok, 500))]) : null;
(async function start() {
  const pre = window.CALLIT_PRE || {};
  if (app.dataset.apercu) pre.t5 = app.querySelector('.acp-h > .t5:not(.t5-place)'); // repris par accueil-top5.js : reste affiché jusqu'au vrai
  // Accueil de la dernière visite déjà remis par demarrage.js : il reste affiché le temps que les cartes soient prêtes
  // Écran d'attente : le logo animé déjà lancé par index.html continue (on n'ajoute que la phrase)
  if (!app.dataset.apercu) {
    const enCours = app.querySelector('.loading .cl-mix'), sub = `<div class="sub">${esc(F('Chargement des cartes {0}…', GI.name))}</div>`;
    if (enCours) { app.querySelector('.loading .sub')?.remove(); app.querySelector('.loading').insertAdjacentHTML('beforeend', sub); }
    else app.innerHTML = `<div class="loading ouvre"><div class="title"><span class="cl-mix" style="font-size:60px"></span></div>${sub}</div>`;
    window.CallItLogoAnime?.scan(app);
  }
  await i18nReady;
  // Accueil sans aperçu de la dernière visite : on montre tout de suite sa forme (haut de page, choix du jeu, blocs gris).
  // Ses boutons attendent les cartes (comme ceux de l'aperçu, voir demarrage.js) ; les liens et la recherche marchent.
  if (!app.dataset.apercu && S.face && (ADR.hash.split('?')[0] || '#/') === '#/') try { app.innerHTML = homeSkeleton(); } catch (e) {}
  // Première ouverture (17/12/2026 : « l'écran arrive 2 fois au tout début ») : Bienvenue tout de suite, sans passer par
  // l'écran clair « Chargement des cartes ». Les cartes se chargent derrière ; « Suivant » et le choix des jeux marchent déjà.
  else if (!S.face && /^(#\/?)?$/.test(ADR.hash)) try { introDraw(); } catch (e) {}
  document.addEventListener('click', e => { if (!DB && e.target.closest && e.target.closest('#app button, #app [data-act], #app select') && !e.target.closest('[data-act="reload"], .intro [data-act="inext"], .intro [data-act="iback"], .intro [data-act="wjeu"]')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  let b0;
  // Accueil : la liste des images qui existent est attendue un court instant. Arrivée juste après, elle faisait redessiner toute la page,
  // et des images qui n'existent pas étaient d'abord demandées (30/12/2026)
  const listeImages = GAME === 'pkm' && S.face && /^(#\/?)?$/.test(ADR.hash) ? IMGS_PRET : null;
  const base = fetchGame(GAME), images = listeImages && base.then(() => Promise.race([listeImages, new Promise(ok => setTimeout(ok, 400))]), () => {});
  try { [b0] = await Promise.all([base, images, Promise.resolve(fichiersLus()).then(() => besoins(ADR.hash, 700))]); setGame(b0); } catch (e) {
    app.innerHTML = `<div class="loading"><div class="title">${logo(30)}</div><div class="sub">Impossible de charger les cartes. Vérifie ta connexion puis recharge la page.</div><button class="btn" data-act="reload">Recharger</button></div>`; delete app.dataset.apercu; pre.pret = performance.now(); return;
  }
  lastRoute = ADR.hash.split('?')[0];
  // Accueil : les images de « En hausse » sont demandées avant de dessiner la page (30/12/2026)
  if (S.face && /^(#\/?)?$/.test(ADR.hash) && window.CallItTop5) try { CallItTop5.avance(); } catch (e) {}
  if (!app.dataset.apercu && S.face && /^(#\/?)?$/.test(ADR.hash)) VAG = { n: 0 }; // sans copie gardée : du haut vers le bas
  recordHistory(); render(); pre.pret = performance.now();
  if (sealedCol.length) loadSealed();
  if (acctReady() && (hadSession() || /[?&]code=/.test(location.search))) supa();
  // Après le premier affichage : les images de Magic, les cartes hors base (tout de suite si l'écran ouvert peut en montrer),
  // puis le texte de recherche
  chargerImages(b0);
  if (PKM) { if (/^#\/(recherche|carte\/cm|collection|envies|revente)/.test(ADR.hash)) loadCmExtra(b0); else whenIdle(() => loadCmExtra(b0)); }
  prepareHay(); fzWarm(); // le dictionnaire des fautes de frappe se prépare après le texte de recherche
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { // localhost : essais
    // Une nouvelle version de l'appli vient de s'installer (sw.js) : maj.js propose « Mettre à jour » si la version a changé.
    // On ne recharge plus d'office : la page ouverte continue de marcher, la nouvelle version sert à la prochaine ouverture.
    const hadSW = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && window.CallItMaj && window.CallItMaj.nouvelleCopie) window.CallItMaj.nouvelleCopie(); });
    // Prix du matin ou taux du jour arrivés en arrière-plan : appliqués sans recharger
    navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; if (d.type === 'callit-donnees') dataChanged(d.fichier); });
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
      // Ce qu'il faut garder sur l'appareil pour ouvrir l'appli tout de suite la prochaine fois, même sans réseau
      const keep = [b0.fichier, 'data/rates.json', 'data/evol/' + b0.g + '.json'].concat(b0.g === 'pkm' ? ['data/prix.json'] : [], UI !== 'fr' ? ['i18n/' + UI + '.json'] : []);
      if (reg.active) reg.active.postMessage({ type: 'callit-garder', fichiers: keep });
    }).catch(() => {});
  }
})();
/* Données relues en arrière-plan par le service worker et changées depuis l'ouverture (relevé des prix du matin,
   taux de change du jour) : on les applique tout de suite, sans recharger la page. */
async function dataChanged(f) {
  if (!DB) return;
  const j = await fetch(f).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!j) return;
  if (f === 'data/prix.json') {
    prixLu = j;
    const b = GAME_MEM.get('pkm'), pj = readPrices(j); // les cartes Pokémon gardées en mémoire, même si un autre jeu est affiché
    if (!b || !pj || (b.prix && pj.guide <= b.prix.guide) || pj.guide.slice(0, 19) < String(b.db.generated || '').slice(0, 19)) return;
    b.prix = pj;
    for (const c of b.db.cards) { const p = c.cm ? pj.row(c.cm, b.db.priceFields) : null; if (p) c.p = p; }
    for (const c of b.cards) c._q = c._qh = c._ix = undefined; // cotes déjà calculées avec les prix d'hier : à refaire (24/12/2026)
    if (b !== GAME_MEM.get(GAME)) { b.cache = null; return; } // listes calculées avec les anciens prix : refaites au retour
    PRIX = pj; moversCache = null; SET_TOP = null; IDX = null; PIDX = null; PETAT = null; TIDX = null; tranchesAt = 0; SIDX = new Map(); render(true); preparerRecherche();
  } else if (/^data\/evol\//.test(f)) {
    const g = f.slice(10, -5), plus = g === 'pkm_plus', b = GAME_MEM.get(plus ? 'pkm' : g), e = b && lireEvol(j), avant = b && (plus ? b.evolPlus : b.evol);
    if (e && !(avant && avant.du >= e.du)) evolArrive(b, e, plus);
  } else if (f === 'data/rates.json') {
    if (!j.rates || (RATES.date && j.date && j.date <= RATES.date)) return;
    RATES = j; render(true);
  }
}
// Pour l'appli mobile : ouvrir le centrage avec une image reçue (« Partager → CallIt! » côté Android/iOS)
// Photo reçue des applis (natif.js) : réponse express pour les groupes (reponse-express.js), sinon le centrage habituel
window.CallItCentrage = blob => { if (!blob) return; if (window.CallItExpress) return CallItExpress(blob); if (ADR.hash.split('?')[0] !== '#/centrage') ADR.hash = '#/centrage'; setTimeout(() => ctrLoad(blob instanceof File ? blob : new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' })), 50); };
