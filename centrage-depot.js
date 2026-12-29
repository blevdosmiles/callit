/* Page « Outil de centrage » (outils/pages_seo.py) : la photo choisie ici s'ouvre directement dans « Mesurer le centrage ».
   Même dépôt que « Partager → CallIt! » (cache callit-partage, lu puis effacé par app.js) ; partage=page : mesure habituelle,
   sans la fenêtre « Réponse pour le groupe ». Sans ce cache (navigation privée ancienne), l'écran du centrage s'ouvre sans photo. */
(function () {
  'use strict';
  const i = document.getElementById('ctphoto'), zone = document.querySelector('.outil .neb');
  if (!i) return;
  async function ouvrir(f) {
    if (!f) return;
    document.body.classList.add('ct-ouvre');
    let suite = '';
    try { await (await caches.open('callit-partage')).put('/photo', new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } })); suite = '?partage=page'; } catch (e) { /* l'écran proposera de choisir la photo */ }
    location.href = '/#/centrage' + suite;
  }
  i.addEventListener('change', () => { const f = i.files[0]; i.value = ''; ouvrir(f); });
  if (zone) {
    zone.addEventListener('dragover', e => e.preventDefault());
    zone.addEventListener('drop', e => { e.preventDefault(); ouvrir([...e.dataTransfer.files].find(f => /^image\//.test(f.type))); });
  }
  addEventListener('pageshow', () => document.body.classList.remove('ct-ouvre'));
})();
