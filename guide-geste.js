/* Guides CallIt! : l'image en haut de l'article fait un petit geste (la loupe balaie la carte, le ballon rebondit…), puis se repose 3,4 s.
   L'image fixe s'affiche d'abord, la vidéo (img/guides/<id>.mp4, outils/images_guides/) se pose dessus une fois prête : même première vue, rien ne saute.
   Rien ne bouge si l'appareil demande moins d'animations ou économise les données, ni quand l'image n'est plus à l'écran.
   Lue en entier avant de jouer : l'iPhone refuse une vidéo que le serveur ne sait pas envoyer par morceaux. */
(function () {
  var im = document.querySelector('.tetea > img'), c = navigator.connection;
  if (!im || !window.fetch || !window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches || (c && c.saveData)) return;
  var v, vu = false, repos = 0;
  function jouer() { if (v && vu && !repos) v.play().catch(function () {}); }
  function poser(b) {
    v = document.createElement('video'); v.muted = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.addEventListener('playing', function () { v.className = 'la'; }); // refusée (économie d'énergie) : l'image fixe reste
    v.addEventListener('ended', function () { repos = setTimeout(function () { repos = 0; jouer(); }, 3400); });
    addEventListener('pageswap', function () { v.style.visibility = 'hidden'; }); // retour à la liste : seule l'image repart
    v.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); im.after(v);
    new IntersectionObserver(function (l) { vu = l[l.length - 1].isIntersecting; if (vu) jouer(); else v.pause(); }, { threshold: .4 }).observe(im);
  }
  var film = im.src.replace(/-l\.webp$/, '.mp4'); // un fichier du site, jamais une photo de l'écran
  fetch(film).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
    if (b) setTimeout(poser, 500, b); // le temps que l'image se pose
  }).catch(function () {});
})();
