/* Pages « Outil de centrage » et « Scanner une carte » (outils/pages_seo.py) : la photo choisie ici s'ouvre directement dans
   l'outil nommé par data-vers (« centrage » ou « scanner »).
   Même dépôt que « Partager → CallIt! » (cache callit-partage, lu puis effacé par app.js et scanner-carte.js) ; partage=page : mesure habituelle,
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
    location.href = '/#/' + (i.dataset.vers || 'centrage') + suite;
  }
  i.addEventListener('change', () => { const f = i.files[0]; i.value = ''; ouvrir(f); });
  if (zone) {
    zone.addEventListener('dragover', e => e.preventDefault());
    zone.addEventListener('drop', e => { e.preventDefault(); ouvrir([...e.dataTransfer.files].find(f => /^image\//.test(f.type))); });
  }
  // Nom et numéro écrits à la main : la recherche de l'appli
  const r = document.querySelector('.outil .rech');
  if (r) r.addEventListener('submit', e => { e.preventDefault(); const q = r.q.value.trim(); if (q) location.href = '/#/recherche?q=' + encodeURIComponent(q); else r.q.focus(); });
  addEventListener('pageshow', () => document.body.classList.remove('ct-ouvre'));
})();
