/* CallIt! · fond clair ou sombre dès la première image (applis des stores uniquement).
   Dans l'appli, demarrage.js n'arrive qu'après une réponse du site : sans ce petit fichier, lu dans <head>,
   on voyait d'abord un écran clair en mode sombre. Même règle que demarrage.js et applyTheme (app/reglages.js). */
(function () {
  var s = {}, h = document.documentElement;
  try { s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}') || {}; } catch (e) {}
  var sombre = s.theme === 'sombre' || ((s.theme || 'auto') === 'auto' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  h.dataset.theme = sombre ? 'dark' : 'light';
  var m = document.querySelector('meta[name="theme-color"]'); if (m && sombre) m.content = '#0c0d0c';
  if (!s.face && /^(#\/?)?$/.test(location.hash)) h.classList.add('premiere'); // Bienvenue, toujours sombre
})();
