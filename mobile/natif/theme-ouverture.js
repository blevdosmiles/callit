/* CallIt! · fond clair ou sombre, et police, dès la première image (applis des stores uniquement).
   Dans l'appli, demarrage.js n'arrive qu'après une réponse du site : sans ce petit fichier, lu dans <head>,
   on voyait d'abord un écran clair en mode sombre. Même règle que demarrage.js et applyTheme (app/reglages.js). */
(function () {
  var s = {}, h = document.documentElement;
  try { s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}') || {}; } catch (e) {}
  var sombre = s.theme === 'sombre' || ((s.theme || 'auto') === 'auto' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  h.dataset.theme = sombre ? 'dark' : 'light';
  var m = document.querySelector('meta[name="theme-color"]'); if (m && sombre) m.content = '#0c0d0c';
  // La nébuleuse livrée avec l'appli : sinon elle disparaissait le temps que celle du site arrive (--ciel, styles.css).
  // Si outils/identite/nuit/ la refait, l'appli garde l'ancienne jusqu'à sa version suivante.
  h.style.setProperty('--ciel-nuit', 'url("' + new URL('nuit-telephone.webp', location.href.split('#')[0]).href + '")');
  // La police livrée avec l'appli : sans elle, le logo changeait de lettres le temps que celle du site arrive (.loading.ouvre, styles.css)
  try {
    var f = new FontFace('Fraunces appli', 'url(polices/fraunces-latin.woff2) format("woff2")', { weight: '400 700', unicodeRange: 'U+0000-00FF, U+2026' });
    document.fonts.add(f); f.load().catch(function () {}); window.CALLIT_POLICE = '"Fraunces appli"';
  } catch (e) {}
  if (!s.face && /^(#\/?)?$/.test(location.hash)) h.classList.add('premiere'); // Bienvenue, toujours sombre
})();
