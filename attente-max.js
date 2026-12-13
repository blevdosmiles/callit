'use strict';
/* CallIt! · Jamais de chargement sans fin (13/12/2026, demande de Jérémie).
   1) Temps maximum pour les appels réseau qui n'en ont pas déjà un : base de données et compte (Supabase) 15 s,
      serveur du site (/api/) 15 s, analyse par l'IA 90 s, fichiers de cartes et de prix 60 s, taux de change 8 s.
      Passé ce temps, l'appel échoue proprement et l'écran montre son message d'erreur habituel.
   2) Filet de sécurité : un « Chargement… » encore affiché après 20 s est remplacé par
      « C'est plus long que prévu » + « Réessayer » (recharge la page ; la collection et les réglages restent sur l'appareil).
   Ouverture de l'appli : 45 s avant le message. Chargé juste après demarrage.js, avant tout le reste. */
(function () {
  const f0 = window.fetch; if (!f0) return;
  function delai(url, init) {
    const m = (init && init.method || 'GET').toUpperCase();
    if (/supabase\.co\/functions\//.test(url) || /\/api\/analyse/.test(url) && m !== 'GET') return 90e3;
    if (/supabase\.co\//.test(url) || /^\/api\/|\/\/[^/]*callitcards\.com\/api\//.test(url)) return 15e3;
    if (/frankfurter/.test(url)) return 8e3;
    if (/^(\.?\/)?(data|historique|i18n)\//.test(url)) return 60e3;
    return 0;
  }
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input && input.url || '';
    const ms = (init && init.signal) || typeof input !== 'string' ? 0 : delai(url, init); // un appel qui a déjà son propre arrêt garde le sien
    if (!ms || typeof AbortController === 'undefined') return f0.apply(this, arguments);
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    return f0.call(this, input, Object.assign({}, init, { signal: ac.signal })).finally(() => clearTimeout(t));
  };
  // Filet de sécurité sur les « Chargement… » qui restent
  const vus = new WeakMap();
  const MSG = () => (window.tr ? tr('C’est plus long que prévu. Vérifie ta connexion.') : 'C’est plus long que prévu. Vérifie ta connexion.');
  const BTN = () => (window.tr ? tr('Réessayer') : 'Réessayer');
  function verifie() {
    const app = document.getElementById('app'); if (!app) return;
    const now = Date.now();
    app.querySelectorAll('.so-vide, .note, .small, .sub, .loading .sub, p').forEach(el => {
      if (el.children.length > 1 || !/^\s*Chargement|^\s*Loading|^\s*Caricamento|^\s*Cargando|^\s*Wird geladen/i.test(el.textContent) || el.textContent.length > 80) return;
      const t = vus.get(el); if (!t) { vus.set(el, now); return; }
      if (now - t < (el.closest('.loading') ? 45e3 : 20e3) || el.dataset.lent) return; // ouverture de l'appli : 45 s (17 s mesurées sur un téléphone lent)
      el.dataset.lent = '1';
      el.innerHTML = `<span class="att-lent"><span>${MSG()}</span><button type="button" class="btn small primary" data-act="attente-reessayer">${BTN()}</button></span>`;
    });
  }
  setInterval(verifie, 2000);
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-act="attente-reessayer"]')) location.reload(); });
})();
