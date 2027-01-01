/* Guides CallIt! : l'image en haut de l'article fait un petit geste, une seule fois (la loupe balaie la carte, le ballon rebondit…), puis ne bouge plus.
   Jérémie, 01/01/2027 : du mouvement sur les petites images, oui ; trop de mouvements dans l'appli, non.
   L'image fixe s'affiche d'abord, la vidéo (img/guides/<id>.mp4, outils/images_guides/) se pose dessus une fois prête : même première vue, rien ne saute.
   Rien ne bouge si l'appareil demande moins d'animations ou économise les données, ni tant que l'image n'est pas à l'écran.
   Lue en entier avant de jouer : l'iPhone refuse une vidéo que le serveur ne sait pas envoyer par morceaux. */
(function () {
  var im = document.querySelector('.tetea > img'), c = navigator.connection;
  if (!im || !window.fetch || !window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches || (c && c.saveData)) return;
  function poser(b) {
    var v = document.createElement('video'); v.muted = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.addEventListener('playing', function () { v.className = 'la'; }); // refusée (économie d'énergie) : l'image fixe reste
    v.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); im.after(v);
    var o = new IntersectionObserver(function (l) { if (l[l.length - 1].isIntersecting) v.play().catch(function () {}); else v.pause(); }, { threshold: .4 });
    o.observe(im); v.addEventListener('ended', function () { o.disconnect(); });
  }
  var film = im.src.replace(/-l\.webp$/, '.mp4'); // un fichier du site, jamais une photo de l'écran
  fetch(film).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
    if (b) setTimeout(poser, 700, b); // l'écran a fini de s'ouvrir : un seul mouvement à la fois
  }).catch(function () {});
})();
