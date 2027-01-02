'use strict';
/* CallIt! · Jamais de chargement sans fin (demande du 13/12/2026).
   1) Temps maximum pour les appels réseau qui n'en ont pas déjà un : base de données et compte (Supabase) 15 s,
      serveur du site (/api/) 15 s, analyse par l'IA 90 s, fichiers de cartes, de prix et de taux 60 s.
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
  const T = t => (window.tr ? tr(t) : t);
  // Ce qu'on essayait de faire, selon l'écran (« indiquer ce qu'on essaie de faire, pour qu'on comprenne mieux »)
  function but(dansOuverture) {
    if (dansOuverture) return T('On télécharge les cartes et leurs cotes. Ensuite elles restent sur ton appareil.');
    const h = (ADR.hash || '#/').slice(2).split(/[/?]/);
    if (h[0] === 'salles') return h[1] === 'u' ? T('On récupère le profil et les cartes de ce collectionneur.') : h[1] === 'moi' ? T('On récupère ton profil et tes publications.') : T('On récupère les dernières publications du Social.');
    if (/^(collection|envies|classeurs|portefeuille)$/.test(h[0])) return T('On met à jour la cote de tes cartes.');
    if (/^(carte|fiche|c)$/.test(h[0])) return T('On récupère les prix et les ventes de cette carte.');
    if (/^(encheres|live|cherche)$/.test(h[0])) return T('On récupère les offres en cours.');
    if (/^(analyse|scanner|centrage)$/.test(h[0])) return T('On prépare la lecture de ta carte.');
    return T('On récupère les infos de cette page.');
  }
  // Bloc « plus long que prévu » : le logo CallIt! animé, ce qu'on essayait de faire, et « Réessayer »
  function bloc(dansOuverture, texteBut) {
    return `<span class="att-lent"><span class="att-logo" aria-hidden="true"><span class="att-orbe"></span><span class="att-marque"><span class="call">Call</span><span class="it">It!</span></span></span><span class="att-tx"><b>${T('C’est plus long que prévu')}</b><span>${texteBut || but(dansOuverture)} ${T('Vérifie ta connexion.')}</span></span><span class="att-acts"><button type="button" class="btn small primary" data-act="attente-reessayer">${T('Réessayer')}</button><button type="button" class="linkbtn" data-act="attente-signaler" data-but="${(texteBut || but(dansOuverture)).replace(/"/g, '&quot;')}">${T('Signaler le problème')}</button></span></span>`;
  }
  window.CallItLent = () => bloc(false);
  function verifie() {
    const app = document.getElementById('app'); if (!app) return;
    const now = Date.now();
    app.querySelectorAll('.so-vide, .note, .small, .sub, .loading .sub, p').forEach(el => {
      if (el.children.length > 1 || !/^\s*Chargement|^\s*Loading|^\s*Caricamento|^\s*Cargando|^\s*Wird geladen/i.test(el.textContent) || el.textContent.length > 80) return;
      const t = vus.get(el); if (!t) { vus.set(el, now); return; }
      if (now - t < (el.closest('.loading') ? 45e3 : 20e3) || el.dataset.lent) return; // ouverture de l'appli : 45 s (17 s mesurées sur un téléphone lent)
      el.dataset.lent = '1';
      el.innerHTML = bloc(!!el.closest('.loading'));
    });
  }
  setInterval(verifie, 2000);
  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    if (e.target.closest('[data-act="attente-reessayer"]')) return location.reload();
    // « Signaler le problème » : la fenêtre des bugs, déjà remplie avec l'écran et ce qui n'a pas chargé
    const s = e.target.closest('[data-act="attente-signaler"]'); if (!s || typeof openFeedback !== 'function') return;
    openFeedback(`${T('Chargement trop long')} (${ADR.hash || '#/'}) : ${s.dataset.but} ${navigator.onLine === false ? T('(hors connexion)') : ''}`.trim());
  });
})();
/* Ouverture lente (02/01/2027, « qu'ils aient une idée du temps restant ») : sous le logo, une jauge fine et son pourcentage, seulement
   si l'attente dépasse 1,5 s. Elle avance avec les fichiers de l'appli réellement lus, puis les cartes quand l'écran demandé les attend.
   Cachée tant que la feuille de style du site n'est pas là (hidden, levé par .ouvre-j dans styles.css). */
(function () {
  const accueil = /^(#\/?)?$/.test(ADR.hash), lus = new Set(), P = window.CALLIT_PRE, moi = document.currentScript;
  let cartes = accueil, j = null, v = 0;
  if (!accueil && P && P.cards) P.cards.then(() => { cartes = true; }, () => {});
  document.addEventListener('load', e => { if (e.target.tagName === 'SCRIPT') lus.add(e.target); }, true);
  function part() {
    const tous = [...document.querySelectorAll('script[src]')], fin = tous.findIndex(s => /(^|\/)app\.js(\?|$)/.test(s.getAttribute('src')));
    if (fin < 0) return 0; // la page n'est pas encore lue jusqu'au bout
    // À partir de ce fichier : ceux d'avant sont arrivés sans être vus, et la jauge s'arrêtait à 40 % dans l'appli, à 80 % sur le site
    const l = tous.slice(Math.max(0, tous.indexOf(moi)), fin + 1), code = l.filter(s => lus.has(s)).length / l.length;
    return accueil ? code : code * .75 + (cartes ? .25 : 0);
  }
  function image() {
    const titre = document.querySelector('#app > .loading.ouvre > .title');
    if (!titre) { if (document.readyState === 'loading' && !document.getElementById('app')) return requestAnimationFrame(image); return; } // l'appli est là
    if (performance.now() > 1500) {
      if (!j) { j = document.createElement('div'); j.className = 'ouvre-j'; j.hidden = true; j.setAttribute('aria-hidden', 'true'); j.innerHTML = '<i><b></b></i><span></span>'; titre.append(j); }
      v += (Math.max(v, part()) - v) * .12; // glisse jusqu'à la vraie valeur, ne recule jamais
      j.querySelector('b').style.transform = `scaleX(${v.toFixed(3)})`; j.querySelector('span').textContent = Math.round(v * 100) + ' %';
    }
    requestAnimationFrame(image);
  }
  requestAnimationFrame(image);
})();
