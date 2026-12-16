/* Chargement de la salle (14/12/2026) : étape en cours, barre, « Le savais-tu ? » selon le jeu. Fichier à part : la page n'accepte
   que les scripts listés dans sa politique de sécurité. */
(function () {
  var box = document.getElementById('chargement'), p = box.querySelector('p'), tx = p.querySelector('.ch-txt'), barre = box.querySelector('.ch-barre i'), sp = box.querySelector('.ch-astuce span');
  // Étapes réelles de la construction (marques de salle.js, dans l'ordre) et ce qu'on en dit
  // (chaque texte annonce l'étape qui SUIT la marque reçue)
  var ETAPES = [['debut', 'Préparation de la 3D…'], ['moteur', 'Tes cartes prennent place…'], ['polices', 'Tes cartes prennent place…'], ['cartes', 'Les murs et le parquet…'],
    ['murs', 'Tes cadres et ton néon…'], ['cadres-neon', 'Tes cartes gradées…'], ['buffet', 'La vitrine des scellés…'], ['vitrine', 'Tes classeurs sur l’étagère…'],
    ['kallax', 'Les meubles…'], ['fauteuil-tapis', 'Les meubles…'], ['table-classeur', 'Les lumières s’allument…'], ['lumieres', 'Les murs et le parquet…'],
    ['piece', 'Préparation des lumières…'], ['shaders', 'Les lumières s’allument…'], ['ambiance', 'Dernières retouches…'], ['post', 'Dernières retouches…']];
  var SALLE = ['Touche un objet pour t’en approcher, puis touche-le encore pour le changer.', 'Tes cartes gradées les plus chères sont posées sur le buffet.',
    'Chaque set commencé de ta collection a son classeur sur l’étagère.', 'Écris ton pseudo en néon et choisis sa couleur et son écriture.',
    'Rends ta salle publique pour que d’autres collectionneurs la visitent.'];
  var JEU = {
    pkm: ['Le tout premier set Pokémon, le Set de Base, est sorti au Japon en octobre 1996.', 'Le Dracaufeu du Set de Base a été dessiné par Mitsuhiro Arita.',
      'Le Pikachu Illustrator, offert aux gagnants d’un concours de dessin en 1998, existe en quelques dizaines d’exemplaires seulement.',
      'Les cartes 1re édition portent un petit tampon noir sous le coin gauche de l’illustration.'],
    mtg: ['Magic : l’Assemblée, sorti en 1993, est le premier jeu de cartes à collectionner.', 'Magic a été imaginé par Richard Garfield.',
      'Les cartes de l’édition Alpha ont des coins plus arrondis que celles des éditions suivantes.', 'Le Black Lotus de l’édition Alpha est l’une des cartes les plus chères du jeu.'],
    ygo: ['Le jeu de cartes Yu-Gi-Oh! est sorti au Japon en 1999.', 'Yu-Gi-Oh! vient du manga de Kazuki Takahashi.', 'Le Dragon Blanc aux Yeux Bleus est l’une des cartes les plus connues du jeu.'],
    op: ['Le jeu de cartes One Piece est sorti en 2022.', 'Les cartes Manga Rare reprennent des cases du manga d’Eiichiro Oda.'],
    lor: ['Lorcana, le jeu de cartes Disney édité par Ravensburger, est sorti en 2023.']
  };
  var TOUS = ['Une carte de valeur se range dans une pochette puis un toploader : les coins s’abîment vite.', 'Range tes classeurs debout : les pages restent bien à plat.'];
  var jeu = (window.CALLIT_SALLE && window.CALLIT_SALLE.jeu) || 'pkm', dit = '', arret = false;
  function melange(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Les astuces tournent en animations du navigateur (opacité et déplacement seulement) : elles continuent pendant que la
  // construction de la salle occupe l'appareil, quand plus aucun script ne peut tourner
  var pile = sp.parentNode, anims = [], DUREE = 7000;
  function pose(textes) {
    anims.forEach(function (a) { a.cancel(); }); anims = []; pile.querySelectorAll('span').forEach(function (e) { e.remove(); });
    var n = textes.length, tot = n * DUREE;
    textes.forEach(function (t, i) {
      var e = document.createElement('span'); e.textContent = t; pile.appendChild(e);
      if (n < 2 || !e.animate || reduit) { if (i) e.remove(); return; }
      var o = function (ms) { return ms / tot; };
      anims.push(e.animate([{ opacity: 0, transform: 'translateX(16px)', offset: 0 }, { opacity: 1, transform: 'none', offset: o(450) },
        { opacity: 1, transform: 'none', offset: o(DUREE - 300) }, { opacity: 0, transform: 'translateX(-16px)', offset: o(DUREE) }, { opacity: 0, transform: 'translateX(-16px)', offset: 1 }],
        { duration: tot, iterations: Infinity, delay: i * DUREE - (i === 0 ? 450 : 0) - deja, easing: 'linear', fill: 'backwards' }));
    });
  }
  var reduit = matchMedia('(prefers-reduced-motion: reduce)').matches, deja = 0, premiere = null, t0 = performance.now();
  function astuce() {
    jeu = (window.CALLIT_SALLE && window.CALLIT_SALLE.jeu) || jeu;
    var autres = melange((JEU[jeu] || []).concat(SALLE, TOUS)).filter(function (t) { return t !== premiere; });
    deja = Math.max(0, performance.now() - t0 - 450); // la première astuce reste à l'écran sans repartir de zéro
    pose([premiere].concat(autres));
  }
  function etape() {
    if (arret || box.hidden) return;
    if (!p.contains(tx)) { arret = true; return; } // salle.js a écrit son message (la 3D ne peut pas s'afficher) : on le laisse
    var T = window.TEMPS || [], n = -1;
    for (var i = 0; i < T.length; i++) for (var j = 0; j < ETAPES.length; j++) if (T[i][0] === ETAPES[j][0] && j > n) n = j;
    var txt = n < 0 ? (window.CALLIT_SALLE ? 'Chargement de la salle…' : 'La 3D se prépare…') : ETAPES[n][1];
    if (txt !== dit) { tx.textContent = txt; dit = txt; }
    barre.style.transform = 'scaleX(' + (n < 0 ? (window.CALLIT_SALLE ? .1 : .04) : .14 + .84 * (n + 1) / ETAPES.length).toFixed(3) + ')';
  }
  // La construction occupe l'appareil d'une étape à l'autre : chaque étape est affichée dès que salle.js la marque
  var T0 = window.TEMPS = window.TEMPS || [], push = T0.push; T0.push = function () { var r = push.apply(T0, arguments); try { etape(); } catch (e) {} return r; };
  // une première astuce tout de suite ; celles du jeu s'y ajoutent dès que l'appli a dit quel jeu (avant la construction)
  premiere = melange(SALLE.concat(TOUS))[0]; pose([premiere]);
  var te = setInterval(etape, 200), ta = setInterval(function () { if (window.CALLIT_SALLE) { clearInterval(ta); astuce(); } }, 50);
  // La salle est prête : le cadre glisse et s'efface au lieu de disparaître d'un coup
  new MutationObserver(function () {
    if (!box.hidden || box.classList.contains('fini')) return;
    clearInterval(ta); clearInterval(te); barre.style.transform = 'scaleX(1)';
    box.hidden = false; box.classList.add('fini'); setTimeout(function () { box.hidden = true; }, 420);
  }).observe(box, { attributes: true, attributeFilter: ['hidden'] });
})();
