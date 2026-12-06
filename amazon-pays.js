/* Guides CallIt! : les liens Amazon mènent à l'Amazon du pays du lecteur (pas seulement de la langue de la page).
   Pays : le fuseau horaire (là où se trouve le lecteur), sinon le pays choisi dans l'appli, sinon la langue du navigateur.
   Chaque lien porte data-q (recherche dans chaque langue) ; on garde l'identifiant partenaire du pays. */
(function () {
  var TAG = { fr: 'callitcards0b-21', it: 'callitcards-21', de: 'callitcards04-21', es: 'callitcards06-21', 'co.uk': 'callitcards0c-21',
    nl: 'callitcards0f-21', pl: 'callitcards03-21', se: 'callitcard076-21',
    com: 'callitcards-20' };
  var DOM = { FR: 'fr', MC: 'fr', LU: 'fr', BE: 'fr', IT: 'it', SM: 'it', VA: 'it', DE: 'de', AT: 'de', CH: 'de', LI: 'de', ES: 'es', AD: 'es', PT: 'es',
    GB: 'co.uk', IE: 'co.uk', MT: 'co.uk', CY: 'co.uk', IS: 'co.uk', NL: 'nl', PL: 'pl', SE: 'se', US: 'com' };
  var TZ = { 'Europe/Paris': 'FR', 'Europe/Monaco': 'FR', 'Europe/Luxembourg': 'LU', 'Europe/Brussels': 'BE', 'Europe/Rome': 'IT', 'Europe/San_Marino': 'IT',
    'Europe/Vatican': 'IT', 'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Vaduz': 'LI',
    'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Africa/Ceuta': 'ES', 'Europe/Andorra': 'AD', 'Europe/Lisbon': 'PT', 'Atlantic/Madeira': 'PT',
    'Atlantic/Azores': 'PT', 'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Malta': 'MT', 'Asia/Nicosia': 'CY', 'Atlantic/Reykjavik': 'IS',
    'Europe/Amsterdam': 'NL', 'Europe/Warsaw': 'PL', 'Europe/Stockholm': 'SE',
    'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Phoenix': 'US', 'America/Los_Angeles': 'US',
    'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US', 'America/Boise': 'US', 'America/Indiana/Indianapolis': 'US' };
  // Langue des recherches pour chaque Amazon (nl, pl, se, com : recherche en anglais)
  var QL = { fr: 'fr', it: 'it', de: 'de', es: 'es', 'co.uk': 'en', nl: 'en', pl: 'en', se: 'en', com: 'en' };
  // Le fuseau horaire passe AVANT le pays choisi dans l'appli : Amazon renvoie le visiteur vers l'Amazon du pays où il se trouve
  // (ex. lien amazon.fr ouvert en Italie → recherche sur amazon.it, la fiche est perdue). Vu par Jérémie le 04/12/2026.
  function pays() {
    try { var z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (TZ[z]) return TZ[z]; } catch (e) { /* rien */ }
    try { var s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}'); if (s && s.country) return s.country; } catch (e) { /* rien */ }
    var t = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < t.length; i++) { var m = /-([A-Za-z]{2})\b/.exec(t[i] || ''); if (m && DOM[m[1].toUpperCase()]) return m[1].toUpperCase(); }
    return null;
  }
  function appliquer(d) {
    if (!d) return;
    // Objets choisis (page « Notre sélection ») : même fiche (ASIN) sur l'Amazon du pays du lecteur.
    var fiches = document.querySelectorAll('a[data-asin][href*="amazon."]');
    for (var j = 0; j < fiches.length; j++) fiches[j].href = 'https://www.amazon.' + d + '/dp/' + fiches[j].getAttribute('data-asin') + '?tag=' + TAG[d];
    var liens = document.querySelectorAll('a[data-q][href*="amazon."]');
    for (var i = 0; i < liens.length; i++) {
      var a = liens[i], q;
      try { q = JSON.parse(a.getAttribute('data-q')); } catch (e) { continue; }
      var k = q[QL[d]] || q.en || q[document.documentElement.lang];
      if (k) a.href = 'https://www.amazon.' + d + '/s?k=' + encodeURIComponent(k).replace(/%20/g, '+') + '&tag=' + TAG[d];
    }
  }
  // 1) tout de suite : fuseau horaire / réglage ; 2) puis le pays de l'adresse IP (celui qu'Amazon utilise pour rediriger).
  appliquer(DOM[pays()]);
  var ip = null;
  try { ip = sessionStorage.getItem('callit.paysIP'); } catch (e) { /* rien */ }
  if (ip) { appliquer(DOM[ip]); return; }
  if (window.fetch) fetch('/api/pays').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !j.pays) return;
    try { sessionStorage.setItem('callit.paysIP', j.pays); } catch (e) { /* rien */ }
    appliquer(DOM[j.pays]);
  }).catch(function () { /* rien */ });
})();
