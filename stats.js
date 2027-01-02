'use strict';
/* Statistiques de visite (GoatCounter : sans cookie, sans donnée personnelle, voir confidentialite.html).
   L'appli change d'écran avec l'adresse #/… : on compte chaque écran, sans ce qui suit le « ? »
   (recherches, filtres) et sans les identifiants personnels (decks, dossiers). */
(function () {
  function screenPath() {
    const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
    if (!parts.length) return '/app';
    // Les pages de cartes et d'illustrateurs sont publiques : on garde lesquelles sont vues
    if ((parts[0] === 'carte' || parts[0] === 'illustrateur') && parts[1]) return '/app/' + parts[0] + '/' + parts[1];
    if (parts[0] === 'guide' && parts[2]) return '/' + parts.slice(1).join('/') + (/\.html$/.test(location.hash) ? '' : '/'); // guide lu dans l'appli : compté comme sa page du site
    return '/app/' + parts[0];
  }
  let last = null;
  function count() {
    if (!window.goatcounter || !window.goatcounter.count) return;
    if (/[?&]code=/.test(location.search)) return; // lien de connexion en cours : jamais envoyé
    const p = screenPath();
    if (p === last) return;
    last = p;
    window.goatcounter.count({ path: p, title: '' });
  }
  window.addEventListener('hashchange', count);
  // Visiteurs envoyés vers le site ou les réseaux d'un illustrateur : un compteur par artiste et par réseau, rien d'autre
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a.netchip'); if (!a || !window.goatcounter || !window.goatcounter.count) return;
    const who = (location.hash.split('/')[2] || '').split('?')[0];
    window.goatcounter.count({ path: 'sortie-artiste/' + who + '/' + (a.dataset.net || 'lien'), title: '', event: true });
  });
  // Clics vers un site partenaire (liens « sponsored » : eBay, Amazon, Etsy…) : un compteur par site et par écran, rien d'autre
  function siteOf(href) {
    try { const h = new URL(href, location.href).hostname.replace(/^www\./, ''); const m = h.match(/(ebay|amazon|etsy|cardmarket|awin|rakuten|wise)/); return m ? m[1] : h.split('.').slice(-2, -1)[0] || 'autre'; } catch (e) { return 'autre'; }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || !window.goatcounter || !window.goatcounter.count) return;
    if (!/\bsponsored\b/.test(a.getAttribute('rel') || '')) return;
    window.goatcounter.count({ path: 'sortie-partenaire/' + siteOf(a.href) + screenPath().replace(/^\/app/, ''), title: '', event: true });
  });
  // Partages (menu de partage du téléphone) : un compteur par écran, seulement quand le partage est fait
  if (navigator.share && !navigator.share.__callit) {
    const share = navigator.share.bind(navigator);
    const wrapped = async function (data) {
      // Fenêtre de partage de l'analyse : on sait si c'est le lien ou l'image (menu du téléphone : WhatsApp, Messenger, MP…)
      const quoi = window.__ciPartage; window.__ciPartage = '';
      const r = await share(data);
      try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: quoi ? 'partage/analyse/' + quoi + '-menu' : 'partage' + screenPath().replace(/^\/app/, '').replace(/^\/carte\/.*/, '/carte'), title: '', event: true }); } catch (e) { /* rien */ }
      return r;
    };
    wrapped.__callit = true;
    try { navigator.share = wrapped; } catch (e) { /* navigateur qui refuse : on ne compte pas */ }
  }
  /* Étapes du parcours (29/11/2026, demandé) : un compteur anonyme par étape, sans cookie ni donnée sur la personne
     ni sur la carte. Scanner ouvert → photo → « Scanner la carte » → carte reconnue → analyse finie, et les partages
     (lien ou image, par le menu du téléphone, copié ou enregistré). GoatCounter → onglet des événements (« parcours/… », « partage/… »). */
  window.CallItEtape = function (nom) {
    try {
      if (!window.goatcounter || !window.goatcounter.count || !/^[a-z0-9/-]{1,60}$/.test(nom)) return;
      window.goatcounter.count({ path: nom, title: '', event: true });
    } catch (e) { /* rien */ }
  };
  /* Par où la personne est arrivée, en un seul mot (02/01/2027, demandé) : lu une fois à l'ouverture, pour compter les nouveaux comptes
     par provenance (app/compte.js). Jamais l'adresse de la page d'où elle vient. */
  window.CallItOrigine = (function () {
    if (window.CallItNatif) return 'appli';
    const ref = (new URLSearchParams(location.search).get('ref') || '').toLowerCase();
    let h = ''; try { h = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { /* rien */ }
    if (ref === 'lien-analyse') return 'lien';
    const t = /^fb-/.test(ref) ? 'facebook' : h;
    for (const [n, r] of [['facebook', /facebook|messenger|^fb\.me$/], ['instagram', /instagram/], ['google', /google/], ['recherche', /bing|duckduckgo|ecosia|qwant|yahoo/], ['youtube', /youtu/], ['tiktok', /tiktok/]]) if (r.test(t)) return n;
    return !h ? 'direct' : h === location.hostname ? 'site' : 'autre';
  })();
  // Premier écran : un peu après le chargement, une fois le lien de connexion éventuel effacé de l'adresse
  // (dans l'appli téléphone, les scripts arrivent après « load » : il n'y était jamais compté)
  const premier = () => setTimeout(count, 1500);
  if (document.readyState === 'complete') premier(); else window.addEventListener('load', premier);
})();
