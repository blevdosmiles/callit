'use strict';
/* CallIt! · démarrage rapide (premier script de la page, dans <head>).
   1) Lance tout de suite le téléchargement de ce que demande le premier écran (cartes du jeu choisi, prix, taux,
      dictionnaire de la langue), pendant que le navigateur lit le reste de l'appli : i18n.js et app.js reprennent
      ces téléchargements (window.CALLIT_PRE) au lieu de les relancer.
   2) Met le thème clair ou sombre avant le premier affichage (pas d'éclair blanc en mode sombre).
   3) Accueil : remet tout de suite l'accueil de la dernière visite (gardé sur l'appareil par app.js), le temps que
      les cartes soient prêtes ; app.js le remplace par le vrai dès qu'elles le sont. Les liens marchent tout de suite,
      les boutons attendent ce moment (une seconde environ). */
(function () {
  const SITE = 'c7f28911e'; // numéro de version du site, écrit automatiquement à chaque mise en ligne (.github/workflows/version.yml)
  let s = {};
  try { s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}') || {}; } catch (e) { /* stockage indisponible */ }
  // Liste de cadeaux ouverte par son lien court (callitcards.com/liste-xxxxxx, liste.js) : la même page que #/liste/xxxxxx
  const liste = /^\/liste-([a-z0-9]{6})\/?$/.exec(location.pathname);
  if (liste) history.replaceState(null, '', '/#/liste/' + liste[1]);
  // Mêmes fichiers que GAMES dans app.js, même langue que pickUiLang dans i18n.js
  const FICHIERS = { pkm: 'data/cards.json', mtg: 'data/jeux/mtg.json', ygo: 'data/jeux/ygo.json', op: 'data/jeux/op.json',
    lor: 'data/jeux/lor.json', fab: 'data/jeux/fab.json', rb: 'data/jeux/rb.json', gun: 'data/jeux/gun.json', dg: 'data/jeux/dg.json', sport: 'data/jeux/sport.json' };
  // Toute première ouverture : fond sombre de l'écran Bienvenue dès le départ (17/12/2026 : l'écran clair d'attente puis Bienvenue = « l'écran arrive 2 fois »)
  if (!s.face && /^(#\/?)?$/.test(location.hash)) document.documentElement.classList.add('premiere');
  // Carte ouverte par un lien : les cartes de son jeu, pas celles du jeu réglé (jeuDuLien dans app.js, 24/12/2026)
  const lien = (/^#\/?(?:carte|cherche)\/(en|ja|cm|mtg|ygo|op|lor|fab|rb|gun|dg)(?::|%3a)/i.exec(location.hash) || [])[1];
  const est = g => Object.prototype.hasOwnProperty.call(FICHIERS, g);
  const game = lien ? (est(lien) ? lien : 'pkm') : est(s.game) ? s.game : 'pkm';
  const LANGUES = ['en', 'fr', 'de', 'es', 'it'];
  const pref = (navigator.languages || [navigator.language || 'en']).map(x => String(x).slice(0, 2).toLowerCase()).find(x => LANGUES.includes(x));
  const ui = LANGUES.includes(s.ui) ? s.ui : (pref || 'en');
  const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  const P = window.CALLIT_PRE = { site: SITE, game, ui, file: FICHIERS[game] };
  // Cartes au format de l'appli (data/appli/, plus légères, faites à chaque mise en ligne), sinon le fichier
  // d'origine (copie de secours du site, essais en local). Applis des stores : seulement avec natif.js version 2.
  // Même règle que chargerBase() dans app.js ; P.lu = le fichier lu.
  const natif = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const appli = game !== 'sport' && (!natif || !!(window.CallItNatif && window.CallItNatif.donnees >= 2)) ? 'data/appli/' + game + '.json' : null;
  const orig = () => json(P.file).then(d => { P.lu = P.file; return d; });
  P.cards = appli ? json(appli).then(d => { P.lu = appli; return d; }, orig) : orig();
  P.cards.catch(() => {}); // l'erreur est traitée par app.js (écran « Impossible de charger les cartes »)
  P.rates = json('data/rates.json').catch(() => null);
  if (game === 'pkm') P.prix = json('data/prix.json').catch(() => null);
  if (game !== 'sport') P.evol = json('data/evol/' + game + '.json').catch(() => null); // évolutions sur 30 jours (chercheEvol dans app.js)
  if (ui !== 'fr') P.i18n = json('i18n/' + ui + '.json').catch(() => null);

  // Thème (même règle que applyTheme dans app.js)
  try {
    const dark = s.theme === 'sombre' || ((s.theme || 'auto') === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch (e) { /* rien */ }

  // Accueil de la dernière visite, pour ce jeu, cette langue et ce visage. Jusqu'au 26/12/2026 il était jeté à chaque mise en ligne
  // (plusieurs par jour) : on revoyait alors les blocs gris pendant 5 secondes. Il est maintenant gardé d'une version à l'autre.
  // Changer ACCUEIL jette l'accueil gardé de tout le monde : la première ouverture après la mise à jour redevient lente (28/12/2026,
  // « un chargement super long »). Préférer une règle CSS qui fait aller l'ancien HTML avec les nouvelles feuilles (voir .acp-nb,
  // accueil-portes.css), et n'augmenter ACCUEIL et DEPUIS que si l'ancien accueil serait vraiment cassé.
  const ACCUEIL = 2, DEPUIS = 1; P.accueil = ACCUEIL;
  try {
    const h = location.hash;
    if (!s.face || !(h === '' || h === '#' || h === '#/')) return;
    const a = JSON.parse(localStorage.getItem('callit.v1.apercu') || 'null');
    if (!a || !a.html || !(a.v >= DEPUIS) || a.game !== game || a.ui !== ui || a.sface !== s.face || !(Date.now() - a.t < 30 * 864e5)) return;
    // On attend que la page ait fini de lire <main id="app"> (l'élément qui le suit existe) avant de le remplir
    const poser = () => {
      const el = document.getElementById('app');
      if (!el || !el.nextSibling) return false;
      el.innerHTML = a.html; el.dataset.apercu = '1'; P.apercuT = performance.now(); // le néon de la vitrine s'allume à partir d'ici (app.js le reprend)
      if (document.body && a.corps) document.body.dataset.face = a.corps;
      return true;
    };
    if (!poser()) { const mo = new MutationObserver(() => { if (poser()) mo.disconnect(); }); mo.observe(document.documentElement, { childList: true, subtree: true }); }
    // Avant que les cartes soient prêtes, les boutons de l'accueil n'ont rien à faire : on les ignore
    document.addEventListener('click', e => {
      if (P.pret || !e.target.closest) return;
      if (e.target.closest('#app button, #app [data-act], #app select')) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  } catch (e) { /* aperçu illisible : écran de chargement normal */ }
})();
/* Parrainage (credits.js) : un lien partagé par un membre porte son code (?p=ABC1234). On le garde tout de suite,
   avant que la connexion ne nettoie l'adresse ; le nouveau compte sera relié à ce parrain après son inscription. */
try {
  const p = (location.search.match(/[?&]p=([A-Za-z0-9]{5,12})/) || location.hash.match(/[?&]p=([A-Za-z0-9]{5,12})/) || [])[1];
  if (p && !localStorage.getItem('callit.parrain')) localStorage.setItem('callit.parrain', JSON.stringify({ c: p.toUpperCase(), t: Date.now() }));
} catch (e) { /* stockage indisponible */ }
